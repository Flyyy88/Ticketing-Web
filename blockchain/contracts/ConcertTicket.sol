// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title ConcertTicket (Hybrid Web2 + Web3 Edition)
 * @notice Smart Contract fokus pada pencetakan tiket, penguncian kursi 3D,
 *         anti-borong (<= 2 tiket/wallet), pasar official resale anti-calo (<= harga asli IDR),
 *         dan verifikasi check-in QR on-chain.
 * @dev Data konser & kategori dikelola oleh Admin & Panitia di Supabase (gratis tanpa gas fee).
 *      Saat pembelian tiket, backend menerbitkan ECDSA Voucher yang diverifikasi di kontrak ini.
 */
contract ConcertTicket {
    uint256 public constant MAX_TICKETS_PER_WALLET = 2;

    address public owner;
    address public voucherSigner;
    uint256 public ticketCount;

    struct BuyVoucher {
        uint256 eventId;
        uint256 tierId;
        string tierName;
        string zoneCode;
        bool isStanding;
        string seatNumber;
        uint256 priceIdr;
        uint256 maxSupply;
        address organizer;
        uint256 deadline;
    }

    struct Ticket {
        uint256 id;
        uint256 eventId;
        uint256 tierId;
        string tierName;
        string zoneCode;
        bool isStanding;
        string seatNumber;
        uint256 originalPriceIdr;
        address organizer;
        address owner;
        bool isUsed;
        bool isForSale;
        uint256 resalePriceIdr;
        uint256 purchasedAt;
    }

    mapping(uint256 => Ticket) public tickets;
    mapping(uint256 => mapping(address => uint256)) public walletEventTicketCount;
    mapping(uint256 => mapping(uint256 => uint256)) public tierSoldCount;
    mapping(uint256 => uint256) public eventRevenueIdr;
    mapping(uint256 => mapping(bytes32 => bool)) public isSeatTaken;
    mapping(uint256 => string[]) private eventTakenSeats;

    event VoucherSignerUpdated(address indexed oldSigner, address indexed newSigner);
    event TicketPurchased(
        uint256 indexed ticketId,
        uint256 indexed eventId,
        uint256 indexed tierId,
        string seatNumber,
        address buyer,
        uint256 priceIdr
    );
    event TicketListedForResale(uint256 indexed ticketId, address indexed seller, uint256 resalePriceIdr);
    event TicketResaleCancelled(uint256 indexed ticketId, address indexed seller);
    event TicketResold(
        uint256 indexed ticketId,
        address indexed seller,
        address indexed buyer,
        uint256 resalePriceIdr
    );
    event TicketCheckedIn(
        uint256 indexed ticketId,
        uint256 indexed eventId,
        string seatNumber,
        address indexed owner,
        uint256 timestamp
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Hanya admin kontrak yang berwenang");
        _;
    }

    constructor(address _voucherSigner) {
        owner = msg.sender;
        voucherSigner = _voucherSigner == address(0) ? msg.sender : _voucherSigner;
    }

    function setVoucherSigner(address _newSigner) external onlyOwner {
        require(_newSigner != address(0), "Alamat signer tidak valid");
        address old = voucherSigner;
        voucherSigner = _newSigner;
        emit VoucherSignerUpdated(old, _newSigner);
    }

    function buyTicket(
        BuyVoucher calldata v,
        bytes calldata signature
    ) external returns (uint256) {
        require(block.timestamp <= v.deadline, "Voucher pembelian sudah kedaluwarsa, silakan coba lagi");
        require(v.eventId > 0 && v.tierId > 0, "Data konser atau kategori tidak valid");
        require(v.priceIdr > 0, "Harga tiket harus lebih dari Rp 0");
        require(v.maxSupply > 0, "Kuota tiket harus lebih dari 0");
        require(v.organizer != address(0), "Alamat wallet panitia tidak valid");

        // Verifikasi ECDSA signature dari server backend (Supabase API)
        bytes32 digest = _hashVoucher(msg.sender, v);
        address recovered = _recoverEthSignedMessage(digest, signature);
        require(recovered == voucherSigner, "Tanda tangan otorisasi pembelian tidak valid");

        require(
            tierSoldCount[v.eventId][v.tierId] < v.maxSupply,
            "Kuota tiket kategori ini sudah habis"
        );
        require(
            walletEventTicketCount[v.eventId][msg.sender] < MAX_TICKETS_PER_WALLET,
            "Batas maksimal 2 tiket per wallet untuk konser ini"
        );

        string memory finalSeatNumber;
        if (v.isStanding) {
            finalSeatNumber = string.concat(
                v.zoneCode,
                "-",
                _toString(tierSoldCount[v.eventId][v.tierId] + 1)
            );
        } else {
            require(bytes(v.seatNumber).length > 0, "Nomor kursi wajib dipilih");
            finalSeatNumber = v.seatNumber;
        }

        bytes32 seatHash = keccak256(bytes(finalSeatNumber));
        require(!isSeatTaken[v.eventId][seatHash], "Kursi ini sudah dipesan penonton lain");

        isSeatTaken[v.eventId][seatHash] = true;
        eventTakenSeats[v.eventId].push(finalSeatNumber);

        tierSoldCount[v.eventId][v.tierId] += 1;
        ticketCount += 1;
        walletEventTicketCount[v.eventId][msg.sender] += 1;
        eventRevenueIdr[v.eventId] += v.priceIdr;

        tickets[ticketCount] = Ticket({
            id: ticketCount,
            eventId: v.eventId,
            tierId: v.tierId,
            tierName: v.tierName,
            zoneCode: v.zoneCode,
            isStanding: v.isStanding,
            seatNumber: finalSeatNumber,
            originalPriceIdr: v.priceIdr,
            organizer: v.organizer,
            owner: msg.sender,
            isUsed: false,
            isForSale: false,
            resalePriceIdr: 0,
            purchasedAt: block.timestamp
        });

        emit TicketPurchased(ticketCount, v.eventId, v.tierId, finalSeatNumber, msg.sender, v.priceIdr);
        return ticketCount;
    }

    function listTicketForResale(uint256 _ticketId, uint256 _resalePriceIdr) external {
        require(_ticketId > 0 && _ticketId <= ticketCount, "Tiket tidak ditemukan");

        Ticket storage ticket = tickets[_ticketId];
        require(ticket.owner == msg.sender, "Anda bukan pemilik tiket ini");
        require(!ticket.isUsed, "Tiket sudah terpakai dan tidak dapat dijual");
        require(!ticket.isForSale, "Tiket sudah terdaftar di pasar resale");
        require(_resalePriceIdr > 0, "Harga jual harus lebih dari Rp 0");
        require(
            _resalePriceIdr <= ticket.originalPriceIdr,
            "Anti-Calo: Harga resale tidak boleh melebihi harga asli tiket"
        );

        ticket.isForSale = true;
        ticket.resalePriceIdr = _resalePriceIdr;

        emit TicketListedForResale(_ticketId, msg.sender, _resalePriceIdr);
    }

    function cancelResale(uint256 _ticketId) external {
        require(_ticketId > 0 && _ticketId <= ticketCount, "Tiket tidak ditemukan");

        Ticket storage ticket = tickets[_ticketId];
        require(ticket.owner == msg.sender, "Anda bukan pemilik tiket ini");
        require(ticket.isForSale, "Tiket tidak sedang dijual di pasar resale");

        ticket.isForSale = false;
        ticket.resalePriceIdr = 0;

        emit TicketResaleCancelled(_ticketId, msg.sender);
    }

    function buyResaleTicket(uint256 _ticketId) external {
        require(_ticketId > 0 && _ticketId <= ticketCount, "Tiket tidak ditemukan");

        Ticket storage ticket = tickets[_ticketId];
        require(ticket.isForSale, "Tiket tidak sedang dijual di pasar resale");
        require(!ticket.isUsed, "Tiket sudah terpakai");
        require(msg.sender != ticket.owner, "Anda tidak dapat membeli tiket milik sendiri");
        require(
            walletEventTicketCount[ticket.eventId][msg.sender] < MAX_TICKETS_PER_WALLET,
            "Batas maksimal 2 tiket per wallet untuk konser ini"
        );

        address previousOwner = ticket.owner;
        uint256 priceIdr = ticket.resalePriceIdr;

        ticket.owner = msg.sender;
        ticket.isForSale = false;
        ticket.resalePriceIdr = 0;
        walletEventTicketCount[ticket.eventId][previousOwner] -= 1;
        walletEventTicketCount[ticket.eventId][msg.sender] += 1;

        emit TicketResold(_ticketId, previousOwner, msg.sender, priceIdr);
    }

    function checkInTicket(uint256 _ticketId) external {
        require(_ticketId > 0 && _ticketId <= ticketCount, "Tiket tidak ditemukan");

        Ticket storage ticket = tickets[_ticketId];
        require(
            msg.sender == ticket.organizer || msg.sender == owner,
            "Hanya panitia konser terkait atau admin yang berwenang melakukan check-in"
        );
        require(!ticket.isUsed, "Tiket sudah pernah digunakan untuk masuk");
        require(!ticket.isForSale, "Tiket sedang dijual di pasar resale, batalkan penjualan terlebih dahulu");

        ticket.isUsed = true;

        emit TicketCheckedIn(_ticketId, ticket.eventId, ticket.seatNumber, ticket.owner, block.timestamp);
    }

    function getTakenSeats(uint256 _eventId) external view returns (string[] memory) {
        return eventTakenSeats[_eventId];
    }

    function getTierSoldCounts(
        uint256 _eventId,
        uint256[] calldata _tierIds
    ) external view returns (uint256[] memory) {
        uint256[] memory counts = new uint256[](_tierIds.length);
        for (uint256 i = 0; i < _tierIds.length; i++) {
            counts[i] = tierSoldCount[_eventId][_tierIds[i]];
        }
        return counts;
    }

    function getTicketsByOwner(address _owner) external view returns (Ticket[] memory) {
        uint256 count = 0;
        for (uint256 i = 1; i <= ticketCount; i++) {
            if (tickets[i].owner == _owner) {
                count++;
            }
        }

        Ticket[] memory result = new Ticket[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= ticketCount; i++) {
            if (tickets[i].owner == _owner) {
                result[idx] = tickets[i];
                idx++;
            }
        }
        return result;
    }

    function getResaleTickets() external view returns (Ticket[] memory) {
        uint256 count = 0;
        for (uint256 i = 1; i <= ticketCount; i++) {
            if (tickets[i].isForSale && !tickets[i].isUsed) {
                count++;
            }
        }

        Ticket[] memory result = new Ticket[](count);
        uint256 idx = 0;
        for (uint256 i = 1; i <= ticketCount; i++) {
            if (tickets[i].isForSale && !tickets[i].isUsed) {
                result[idx] = tickets[i];
                idx++;
            }
        }
        return result;
    }

    function getTicket(uint256 _ticketId) external view returns (Ticket memory) {
        require(_ticketId > 0 && _ticketId <= ticketCount, "Tiket tidak ditemukan");
        return tickets[_ticketId];
    }

    function _hashVoucher(
        address buyer,
        BuyVoucher calldata v
    ) internal view returns (bytes32) {
        bytes32 stringsHash = keccak256(
            abi.encode(v.tierName, v.zoneCode, v.seatNumber)
        );
        return keccak256(
            abi.encode(
                block.chainid,
                address(this),
                buyer,
                v.eventId,
                v.tierId,
                stringsHash,
                v.isStanding,
                v.priceIdr,
                v.maxSupply,
                v.organizer,
                v.deadline
            )
        );
    }

    function _recoverEthSignedMessage(
        bytes32 digest,
        bytes memory signature
    ) internal pure returns (address) {
        require(signature.length == 65, "Panjang signature tidak valid");
        bytes32 ethSignedHash = keccak256(
            abi.encodePacked("\x19Ethereum Signed Message:\n32", digest)
        );
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly ("memory-safe") {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        if (v < 27) {
            v += 27;
        }
        require(v == 27 || v == 28, "Nilai v signature tidak valid");
        return ecrecover(ethSignedHash, v, r, s);
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
