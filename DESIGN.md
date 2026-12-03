# DESIGN.md — Sistem Ticketing Konser Anti-Calo Berbasis Blockchain + 3D Stadium Seat Picker (Web3 Ticketing)

## 1. Ringkasan Eksekutif & Tujuan Sistem
Proyek ini adalah aplikasi web terdesentralisasi (*dApp*) untuk penjualan, pemilihan tempat duduk 3D, pengelolaan, dan verifikasi tiket konser di jaringan **Ethereum Sepolia Testnet**. Pengalaman pengguna (*User Experience*) dirancang menyerupai platform ticketing modern (seperti **Loket.com**) yang dilengkapi **pemilih kursi 3D interaktif bergaya Stadion Gelora Bung Karno (GBK)** berbasis **Three.js**, sementara seluruh logika bisnis kritis—kepemilikan tiket, anti-dobel kursi, pembatasan kuota, aturan batas harga resale, dan status *check-in*—dijalankan secara transparan dan otomatis melalui *Smart Contract*.

### Model Harga & Transaksi (Mode Demo / Non-Publikasi):
* **Harga dalam IDR (+ Estimasi Kurs ETH):** Harga tiket disimpan langsung dalam **Rupiah (IDR)** di Smart Contract (misal `Rp 1.500.000`) dan ditampilkan di UI dalam **IDR** beserta estimasi kurs indikatif ETH agar tetap terasa realistis seperti platform ticketing Indonesia.
* **Transaksi 0 ETH (Hanya Gas Fee Sepolia):** Karena proyek ini bukan untuk publikasi komersial, seluruh transaksi pembelian tiket dan pembelian resale bersifat **non-payable (0 ETH nilai pembayaran)**—pengguna **hanya membayar gas fee SepoliaETH gratis** dari testnet, tanpa perlu memindahkan saldo ETH asli. Pencatatan omzet/pendapatan konser tetap tersimpan transparan di *on-chain ledger* dalam satuan IDR.

### Masalah yang Diselesaikan:
1. **Bot & Pemborongan Tiket (*Hoarding*):** Dibatasi secara paksa di level protokol maksimal **2 tiket per alamat wallet** untuk setiap konser (berlaku untuk pembelian perdana maupun pembelian *resale*).
2. **Permainan Harga Calo (*Scalping*):** Tiket tidak memiliki fungsi transfer bebas antar-wallet. Pemilik tiket yang batal hadir hanya dapat menjual tiket melalui **Pasar Official Resale** di dalam sistem dengan batas harga keras **$\le 100\%$ dari harga asli kategori tiket (dalam IDR)**.
3. **Double-Booking Kursi:** Pemilihan kursi di stadion 3D divalidasi langsung di Smart Contract (`isSeatTaken`), sehingga tidak mungkin ada dua penonton memiliki nomor kursi yang sama.
4. **Tiket Palsu & Penyalahgunaan Screenshot QR:** QR Code tiket hanya berfungsi sebagai penunjuk identitas (*pointer*). Validasi sesungguhnya membaca kepemilikan terbaru (*live on-chain owner*) dan status pemakaian (`isUsed`) langsung dari blockchain saat dipindai oleh kamera panitia.
5. **Ketidaktransparanan Kuota & Statistik:** Sisa kuota per kategori, kursi yang sudah terisi, dan total omzet IDR tercatat terbuka di blockchain dan dapat diverifikasi publik melalui Sepolia Etherscan.

---

## 2. Kebutuhan Fungsional & Aktor Sistem

### A. Aktor / Peran Pengguna
| Peran | Deskripsi | Hak Akses Utama |
| :--- | :--- | :--- |
| **Pengunjung (Guest)** | Pengguna yang belum menghubungkan wallet | Melihat katalog konser, menjelajahi denah stadion 3D (mode *read-only*), melihat detail kategori tiket & kursi tersedia, dan melihat daftar Pasar Resale. |
| **Pembeli / Penonton (Attendee)** | Wallet yang terhubung ke jaringan Sepolia | Memilih zona/kursi di stadion 3D (kursi bernomor untuk VIP/CAT 1/CAT 2 atau *standing* untuk Festival), membeli tiket perdana (maks. 2/konser, 0 ETH + gas fee), melihat e-ticket & QR Code, menjual tiket di Pasar Resale ($\le$ harga asli IDR), membatalkan resale, dan membeli tiket resale. |
| **Panitia (Organizer)** | Wallet pembuat konser | Membuat konser baru, menambahkan multi-kategori tiket yang terpetakan ke zona stadion 3D (`VIP`, `FESTIVAL`, `CAT1`, `CAT2`), membuka/menutup status penjualan konser (`setEventActive`), memindai QR Code penonton via kamera (*Gate Scanner*), mengeksekusi *check-in*, dan memantau laporan omzet IDR on-chain. |

### B. Kebutuhan Non-Fungsional
* **Integritas Protokol & Anti-Double-Booking:** Validasi kursi, batas 2 tiket/wallet, dan batas harga resale 100% ditegakkan di Smart Contract.
* **Integritas Jaringan:** Frontend mendeteksi jaringan MetaMask secara otomatis dan menyediakan tombol pindah cepat ke **Ethereum Sepolia (`Chain ID: 11155111 / 0xaa36a7`)**, serta menyediakan fallback Public RPC Sepolia untuk mode *read-only*.
* **Performa 3D:** Rendering stadion 3D menggunakan `InstancedMesh` di Three.js agar ratusan kursi tetap mulus (60 FPS) di desktop maupun mobile, serta dimuat secara *client-side only* (`dynamic(..., { ssr: false })`).
* **Pengalaman Pengguna (UX):** Semua pesan error *revert* dari Solidity diterjemahkan ke bahasa Indonesia yang jelas, disertai indikator loading transaksi (*Menunggu MetaMask -> Memproses di Sepolia -> Berhasil + Link Etherscan*).
* **Responsivitas:** Tampilan optimal di desktop (katalog + 3D stadium viewer) dan mobile (QR Code e-ticket + kamera HP sebagai *Gate Scanner*).

---

## 3. Arsitektur Sistem & Alur Data

### A. Arsitektur Tingkat Tinggi
```text
+===========================================================================+
|                         CLIENT / FRONTEND LAYER                           |
|      Next.js (App Router) + TypeScript + Tailwind CSS + Three.js          |
+---------------------------------------------------------------------------+
| [Katalog & Detail] | [3D Stadium GBK] | [Tiket Saya + QR] | [Panel Panitia]|
|  (Loket.com Style) | (R3F / Three.js) |  (qrcode.react)   | (html5-qrcode) |
+------------------------------------+--------------------------------------+
                                     |
                     Web3 Provider (Ethers.js v6)
                      - Read: Public RPC Sepolia / BrowserProvider
                      - Write: MetaMask Signer (Sepolia — 0 ETH + Gas Fee)
                                     |
                                     v
+===========================================================================+
|                       BLOCKCHAIN / PROTOCOL LAYER                         |
|                 Ethereum Sepolia Testnet (EVM Compatible)                 |
+---------------------------------------------------------------------------+
|                     Smart Contract: ConcertTicket.sol                     |
|  1. Event & Multi-Tier Stadium Registry (Zone Code, Standing/Seated, IDR) |
|  2. Anti-Hoarding & Anti-Double-Booking Engine (<= 2 Tiket & Unique Seat) |
|  3. Official Resale Escrow (Ownership Transfer, Hard Cap <= Harga Asli)   |
|  4. Gate Check-In Validator (Verify Owner & Seat, Mark isUsed = true)     |
|  5. On-Chain Revenue Ledger (Statistik Omzet IDR Transparan per Konser)   |
+===========================================================================+
```

### B. Alur Transaksi Official Resale (Anti-Calo On-Chain, Gas-Fee Only)
```text
Penonton A (Penjual)          Smart Contract                 Penonton B (Pembeli)
       |                            |                                 |
       |-- listTicketForResale() -->|                                 |
       |   (Cek: owner, !isUsed,    |                                 |
       |    priceIdr <= tier.price) |                                 |
       |   Status: isForSale = true |                                 |
       |                            |<-- buyResaleTicket(ticketId) ---|
       |                            |    (0 ETH, bayar gas fee saja)  |
       |                            |    (Cek: isForSale, !isUsed,    |
       |                            |     pembeli != penjual,         |
       |                            |     tiket pembeli < 2)          |
       |                            |                                 |
       |                            |-- Update State On-Chain:        |
       |                            |   - owner = Penonton B          |
       |                            |   - isForSale = false           |
       |                            |   - resalePriceIdr = 0          |
       |                            |   - count[A] -= 1, count[B] += 1|
       |                            |                                 |
       |<-- Event TicketResold -----|-- Tiket & Kursi sah milik B --->|
```

### C. Alur Verifikasi & Check-In Pintu Masuk (Anti-Screenshot)
```text
Layar Penonton (QR Code)      Kamera Panitia (Web)           Smart Contract
       |                            |                               |
       |-- Scan JSON QR Code ------>|                               |
       |   {contract, ticketId,     |                               |
       |    eventId, seatNumber,    |-- getTicketFullInfo(ticketId)>|
       |    owner}                  |<-- Data On-Chain Terbaru -----|
       |                            |                               |
       |                    [VALIDASI REAL-TIME]                    |
       |                    1. Contract address cocok?              |
       |                    2. Event milik panitia ini?             |
       |                    3. QR owner == On-chain owner?          |
       |                       (Tolak jika screenshot lama!)        |
       |                    4. isForSale == false?                  |
       |                    5. isUsed == false?                     |
       |                            |                               |
       |               [JIKA VALID -> TAMPIL HIJAU]                 |
       |               (Tampil Nama Konser, Tier, Nomor Kursi)      |
       |                            |-- checkInTicket(ticketId) --->|
       |                            |   (Set isUsed = true)         |
       |                            |<-- Event TicketCheckedIn -----|
```

---

## 4. Spesifikasi Detail Smart Contract (`ConcertTicket.sol`)

Gunakan **Solidity `^0.8.20`**. Gunakan pesan `require` berbahasa Indonesia yang jelas dan konsisten (atau *Custom Errors* yang di-mapping di `format.ts`).

### A. Konstanta & Struktur Data (`Structs`)
```solidity
uint256 public constant MAX_TICKETS_PER_WALLET = 2;

struct Event {
    uint256 id;
    string name;
    string description;
    string category;        // Contoh: "Musik", "Festival", "Indie", "Kampus"
    string venue;           // Contoh: "Stadion Utama Gelora Bung Karno (GBK)"
    string date;            // Format tampil, misal: "20 Desember 2026, 19:00 WIB"
    string imageUrl;        // URL poster konser
    address organizer;
    bool isActive;
    uint256 totalRevenueIdr; // Total omzet tercatat dalam IDR (on-chain ledger)
}

struct TicketTier {
    uint256 id;
    uint256 eventId;
    string tierName;        // Contoh: "VIP Floor", "Festival Standing", "CAT 1 Tribun Bawah", "CAT 2 Tribun Atas"
    string zoneCode;        // Pemetaan zona 3D: "VIP", "FESTIVAL", "CAT1", "CAT2"
    bool isStanding;        // true = standing (nomor antrean otomatis), false = seated (pilih kursi 3D)
    uint256 priceIdr;       // Harga dalam Rupiah (IDR), misal 1500000 untuk Rp 1.500.000
    uint256 maxSupply;
    uint256 sold;
}

struct Ticket {
    uint256 id;
    uint256 eventId;
    uint256 tierId;
    string seatNumber;      // Contoh: "VIP-A04", "CAT1-W-B07", atau "FEST-001" (otomatis untuk standing)
    address owner;
    bool isUsed;
    bool isForSale;
    uint256 resalePriceIdr; // Harga resale dalam IDR (wajib <= tier.priceIdr)
    uint256 purchasedAt;    // block.timestamp
}
```

### B. State Variables & Mappings
* `uint256 public eventCount;`
* `uint256 public tierCount;`
* `uint256 public ticketCount;`
* `mapping(uint256 => Event) public events;`
* `mapping(uint256 => TicketTier) public ticketTiers;`
* `mapping(uint256 => Ticket) public tickets;`
* `mapping(uint256 => uint256[]) private eventTierIds;` — Daftar ID tier milik satu konser.
* `mapping(uint256 => mapping(address => uint256)) public walletEventTicketCount;` — Melacak jumlah tiket aktif milik suatu wallet di konser tertentu.
* `mapping(uint256 => mapping(bytes32 => bool)) public isSeatTaken;` — Mencegah *double-booking* kursi (`eventId => keccak256(seatNumber) => bool`).
* `mapping(uint256 => string[]) private eventTakenSeats;` — Daftar seluruh kursi yang sudah terjual di suatu konser agar 3D Stadium di frontend langsung sinkron dalam 1 kali panggilan view.

### C. Events (Logging On-Chain)
* `event EventCreated(uint256 indexed eventId, string name, address indexed organizer);`
* `event EventStatusUpdated(uint256 indexed eventId, bool isActive);`
* `event TierAdded(uint256 indexed tierId, uint256 indexed eventId, string tierName, string zoneCode, bool isStanding, uint256 priceIdr, uint256 maxSupply);`
* `event TicketPurchased(uint256 indexed ticketId, uint256 indexed eventId, uint256 indexed tierId, string seatNumber, address buyer, uint256 priceIdr);`
* `event TicketListedForResale(uint256 indexed ticketId, address indexed seller, uint256 resalePriceIdr);`
* `event TicketResaleCancelled(uint256 indexed ticketId, address indexed seller);`
* `event TicketResold(uint256 indexed ticketId, address indexed seller, address indexed buyer, uint256 resalePriceIdr);`
* `event TicketCheckedIn(uint256 indexed ticketId, uint256 indexed eventId, string seatNumber, address indexed owner, uint256 timestamp);`

### D. Aturan Validasi & Spesifikasi Fungsi

1. **`createEvent(string _name, string _description, string _category, string _venue, string _date, string _imageUrl)`**
   * Validasi: `_name`, `_venue`, dan `_date` tidak boleh kosong.
   * Aksi: Increment `eventCount`, simpan struct `Event` dengan `organizer = msg.sender`, `isActive = true`, `totalRevenueIdr = 0`, emit `EventCreated`.

2. **`setEventActive(uint256 _eventId, bool _isActive)`**
   * Validasi: Event ada dan `msg.sender == events[_eventId].organizer`.
   * Aksi: Set `events[_eventId].isActive = _isActive`, emit `EventStatusUpdated`.

3. **`addTicketTier(uint256 _eventId, string _tierName, string _zoneCode, bool _isStanding, uint256 _priceIdr, uint256 _maxSupply)`**
   * Validasi: Event ada, `msg.sender == events[_eventId].organizer`, `_tierName` & `_zoneCode` tidak kosong, `_priceIdr > 0`, `_maxSupply > 0`.
   * Aksi: Increment `tierCount`, simpan `TicketTier`, masukkan `tierCount` ke `eventTierIds[_eventId]`, emit `TierAdded`.

4. **`buyTicket(uint256 _tierId, string calldata _seatNumber)`** *(non-payable — 0 ETH, hanya gas fee)*
   * Validasi:
     * Tier ada dan event berstatus `isActive` ("Penjualan tiket konser ini sedang ditutup").
     * `tier.sold < tier.maxSupply` ("Kuota tiket kategori ini sudah habis").
     * `walletEventTicketCount[tier.eventId][msg.sender] < MAX_TICKETS_PER_WALLET` ("Batas maksimal 2 tiket per wallet untuk konser ini").
   * Penentuan Kursi / Standing:
     * Jika `tier.isStanding == true` (contoh: zona `FESTIVAL`): abaikan input manual (atau auto-generate) menjadi label antrean unik seperti `string.concat(tier.zoneCode, "-", Strings.toString(tier.sold + 1))` (misal `"FESTIVAL-1"`, `"FESTIVAL-2"`).
     * Jika `tier.isStanding == false` (contoh: `VIP`, `CAT1`, `CAT2`): wajib `bytes(_seatNumber).length > 0` ("Nomor kursi wajib dipilih") dan `!isSeatTaken[tier.eventId][keccak256(bytes(_seatNumber))]` ("Kursi ini sudah dipesan penonton lain").
   * Aksi:
     * Increment `tier.sold` dan `ticketCount`.
     * Tandai kursi terisi: `isSeatTaken[tier.eventId][seatHash] = true` dan push `finalSeatNumber` ke `eventTakenSeats[tier.eventId]`.
     * Increment `walletEventTicketCount[tier.eventId][msg.sender]`.
     * Tambahkan `tier.priceIdr` ke `events[tier.eventId].totalRevenueIdr`.
     * Simpan struct `Ticket` baru (`seatNumber = finalSeatNumber`, `owner = msg.sender`, `isUsed = false`, `isForSale = false`, `resalePriceIdr = 0`, `purchasedAt = block.timestamp`).
     * Emit `TicketPurchased`.

5. **`listTicketForResale(uint256 _ticketId, uint256 _resalePriceIdr)`**
   * Validasi:
     * Tiket ada dan `ticket.owner == msg.sender` ("Anda bukan pemilik tiket ini").
     * `!ticket.isUsed` ("Tiket sudah terpakai dan tidak dapat dijual").
     * `!ticket.isForSale` ("Tiket sudah terdaftar di pasar resale").
     * `_resalePriceIdr > 0` ("Harga jual harus lebih dari Rp 0").
     * `_resalePriceIdr <= ticketTiers[ticket.tierId].priceIdr` (**"Anti-Calo: Harga resale tidak boleh melebihi harga asli tiket"**).
   * Aksi: Set `ticket.isForSale = true`, `ticket.resalePriceIdr = _resalePriceIdr`, emit `TicketListedForResale`.

6. **`cancelResale(uint256 _ticketId)`**
   * Validasi: Tiket ada, `ticket.owner == msg.sender`, `ticket.isForSale == true`.
   * Aksi: Set `ticket.isForSale = false`, `ticket.resalePriceIdr = 0`, emit `TicketResaleCancelled`.

7. **`buyResaleTicket(uint256 _ticketId)`** *(non-payable — 0 ETH, hanya gas fee)*
   * Validasi:
     * Tiket ada, `ticket.isForSale == true`, `!ticket.isUsed`.
     * `msg.sender != ticket.owner` ("Anda tidak dapat membeli tiket milik sendiri").
     * `walletEventTicketCount[ticket.eventId][msg.sender] < MAX_TICKETS_PER_WALLET` ("Batas maksimal 2 tiket per wallet untuk konser ini").
   * Aksi:
     * Simpan `address previousOwner = ticket.owner;` dan `uint256 priceIdr = ticket.resalePriceIdr;`.
     * Update state: `ticket.owner = msg.sender`, `ticket.isForSale = false`, `ticket.resalePriceIdr = 0`, `walletEventTicketCount[ticket.eventId][previousOwner] -= 1`, `walletEventTicketCount[ticket.eventId][msg.sender] += 1`.
     * Emit `TicketResold`.

8. **`checkInTicket(uint256 _ticketId)`**
   * Validasi:
     * Tiket ada.
     * `msg.sender == events[ticket.eventId].organizer` ("Hanya panitia konser terkait yang berwenang melakukan check-in").
     * `!ticket.isUsed` ("Tiket sudah pernah digunakan untuk masuk").
     * `!ticket.isForSale` ("Tiket sedang dijual di pasar resale, batalkan penjualan terlebih dahulu").
   * Aksi: Set `ticket.isUsed = true`, emit `TicketCheckedIn`.

9. **View Functions (Untuk Kemudahan Query Frontend & 3D Stadium):**
   * `getAllEvents() external view returns (Event[] memory)`
   * `getEventTiers(uint256 _eventId) external view returns (TicketTier[] memory)`
   * `getTakenSeats(uint256 _eventId) external view returns (string[] memory)` — Mengembalikan daftar seluruh nomor kursi terjual agar denah 3D langsung menandai kursi terisi.
   * `getTicketsByOwner(address _owner) external view returns (Ticket[] memory)`
   * `getResaleTickets() external view returns (Ticket[] memory)`
   * `getOrganizerEvents(address _organizer) external view returns (Event[] memory)`
   * `getTicketFullInfo(uint256 _ticketId) external view returns (Ticket memory, Event memory, TicketTier memory)`

---

## 5. Spesifikasi Protokol QR Code & Gate Scanner

### A. Format Payload QR Code
QR Code yang dirender di kartu tiket penonton (`qrcode.react`) menggunakan format JSON standar:
```json
{
  "app": "WEB3_TICKET_V1",
  "contract": "0xCONTRACT_ADDRESS",
  "ticketId": 12,
  "eventId": 1,
  "seatNumber": "VIP-A04",
  "owner": "0xBUYER_WALLET_ADDRESS"
}
```

### B. Logika Validasi Sisi Panitia (`QRScanner.tsx`)
Menggunakan `html5-qrcode` untuk mengakses kamera browser, serta menyediakan **tab input manual `Ticket ID`** sebagai cadangan jika perangkat tidak memiliki kamera.

Saat QR terpindai, sistem memanggil `getTicketFullInfo(ticketId)` dan mengevaluasi kondisi secara berurutan:
1. **Format Invalid / Kontrak Berbeda:** **MERAH — "QR Code Tidak Valid / Bukan Tiket Resmi"**.
2. **Bukan Konser Milik Panitia Ini:** Jika `event.organizer.toLowerCase() !== connectedWallet.toLowerCase()` -> **KUNING — "Tiket Ini Milik Konser Penyelenggara Lain"**.
3. **Screenshot Kedaluwarsa (Tiket Sudah Dijual):** Jika `qr.owner.toLowerCase() !== onChainTicket.owner.toLowerCase()` -> **MERAH — "DITOLAK: Pemilik Tiket Sudah Berubah (Indikasi Screenshot Lama)"**.
4. **Tiket Sudah Dipakai:** Jika `onChainTicket.isUsed === true` -> **MERAH — "DITOLAK: Tiket Sudah Digunakan Sebelumnya"**.
5. **Tiket Sedang Dijual:** Jika `onChainTicket.isForSale === true` -> **KUNING — "Tiket Masih Terdaftar di Pasar Resale"**.
6. **Lolos Semua Validasi:** Tampilkan kartu **HIJAU — "TIKET VALID & ASLI"** (Nama Konser, Kategori Tier, **Nomor Kursi / Zona Standing**, ID Tiket, Alamat Pemilik) disertai tombol besar **"Konfirmasi Check-In (On-Chain)"** yang memicu `checkInTicket(ticketId)`.

---

## 6. Desain UI/UX, Format Kurs IDR & 3D Stadium Seat Picker

### A. Arah Estetika & Sistem Desain
* **Tema:** Clean Modern Ticketing (latar terang bersih `slate-50`, kartu putih `white`, border halus `slate-200`, warna primer biru/indigo `#1D4ED8` / `#4F46E5`, badge status semantik hijau *emerald*, kuning *amber*, merah *rose*), dengan kanvas 3D stadion bernuansa *night concert* elegan (`#0F172A`) agar pencahayaan panggung dan warna kursi kontras dan jelas.
* **Format Harga (IDR Utama + Estimasi Kurs ETH):**
  * Contoh tampilan: **`Rp 1.500.000`** *(≈ 0.0300 ETH)* dengan badge info **"Mode Testnet: 0 ETH (Hanya Gas Fee Sepolia)"**.
  * Helper `lib/currency.ts` menyediakan `formatIdr(amount)` (`Rp 1.500.000`) dan `formatIdrWithEthEstimate(amount)` menggunakan kurs indikatif yang dapat dikonfigurasi (misal `1 ETH = Rp 50.000.000`).
* **Tipografi:** Sans-serif bersih (`Plus Jakarta Sans` / `Inter`), dengan `font-mono` khusus untuk alamat wallet (`0x1234...abcd`), ID tiket (`#0012`), nomor kursi (`VIP-A04`), dan nominal harga.
* **Komponen Global:**
  * **Navbar Sticky:** Logo **TiketChain**, navigasi (`Jelajah Konser`, `Pasar Resale`, `Tiket Saya`, `Panel Panitia`), indikator jaringan (*Sepolia Testnet* / tombol *Pindah ke Sepolia*), dan tombol **Connect Wallet**.
  * **Toast Notification:** Umpan balik *real-time* status transaksi (*Menunggu Konfirmasi MetaMask -> Memproses di Sepolia -> Berhasil + Link Etherscan*).

### B. Spesifikasi 3D Stadium Seat Picker (Three.js — Gaya Stadion GBK)
Dibangun menggunakan **`three`**, **`@react-three/fiber`**, dan **`@react-three/drei`** di halaman detail konser (`events/[id]/page.tsx`):

1. **Geometri Stadion GBK-Style (Prosedural):**
   * **Struktur Oval Stadion:** Struktur atap cincin khas stadion utama, dinding mangkuk stadion, dan lapangan hijau/hitam konser di bagian tengah.
   * **Panggung Utama (Main Stage):** Terletak di sisi Selatan lapangan, lengkap dengan *catwalk*, layar LED backdrop bercahaya, menara speaker, dan sorotan *spotlight*.
   * **4 Zona Pemetaan (`zoneCode`):**
     * **`VIP` (Seated — Floor Depan Panggung):** Baris kursi eksklusif paling dekat dengan panggung & *catwalk* (misal 40 kursi: `VIP-A01` s/d `VIP-D10`), warna aksen ungu/indigo.
     * **`FESTIVAL` (Standing — Tengah Lapangan):** Area berdiri luas di belakang VIP; klik area ini langsung memilih zona Festival Standing dengan nomor antrean otomatis (`FESTIVAL-1`, `FESTIVAL-2`, dst.), warna aksen cyan/biru muda.
     * **`CAT1` (Seated — Tribun Bawah Melingkar):** Tribun tingkat 1 mengelilingi sisi Barat, Utara, dan Timur (misal 90 kursi: `CAT1-W01`, `CAT1-N01`, `CAT1-E01`, dst.), warna aksen biru.
     * **`CAT2` (Seated — Tribun Atas Melingkar):** Tribun tingkat 2 lebih tinggi dan melingkar di atas CAT 1 (misal 120 kursi: `CAT2-W01`, `CAT2-N01`, `CAT2-E01`, dst.), warna aksen teal/amber.
2. **Interaktivitas & Kontrol Kamera:**
   * **OrbitControls:** Putar 360°, zoom in/out, pan secara halus.
   * **Quick Zone Camera Preset:** Tombol cepat (`Overview Stadion`, `VIP`, `Festival`, `CAT 1`, `CAT 2`) yang menggerakkan kamera mulus (*smooth lerp*) menuju zona terpilih.
   * **Klik Kursi / Zona:**
     * Hanya zona yang memiliki tier aktif di konser tersebut yang dapat dipilih.
     * Kursi tersedia (warna tier) -> hover (highlight terang + tooltip nomor kursi & harga IDR) -> klik (**hijau emerald + ring glow**).
     * Kursi terjual dari `getTakenSeats(eventId)` -> warna **abu-abu gelap** (nonaktif).
   * **Mode "Lihat dari Kursi" (*View from Seat*):** Saat kursi (atau zona Festival) dipilih, pengguna bisa menekan tombol **"Intip View ke Panggung"** agar kamera berpindah ke posisi mata penonton di kursi tersebut menghadap langsung ke panggung!
   * **Optimasi Performa:** Kursi dirender menggunakan `InstancedMesh` (atau grup ringan per zona) agar frame rate tetap 60 FPS di laptop maupun HP.

### C. Rincian Halaman Frontend (`frontend/src/app/`)

1. **Beranda / Katalog Konser (`/`):**
   * Hero pencarian & filter kategori (*Semua, Musik, Festival, Kampus, Indie*).
   * Banner edukasi singkat (Maks. 2 Tiket/Wallet, Pilih Kursi 3D GBK, Resale Harga Resmi IDR, Verifikasi QR On-Chain).
   * Grid Kartu Konser (3 kolom desktop): Poster 16:9, badge kategori, status aktif/ditutup, tanggal & venue, *"Mulai dari Rp X.XXX.XXX"*, dan sisa kuota total.

2. **Detail Konser & 3D Stadium Seat Picker (`events/[id]/page.tsx`):**
   * Header info konser (poster, tanggal, venue, deskripsi, alamat panitia, indikator `Kuota Wallet Anda: X / 2 Tiket`).
   * **Layout 2 Kolom (Desktop) / Bertumpuk (Mobile):**
     * **Kiri (Lebar ~65%):** Kanvas **3D Stadium GBK (`Stadium3DViewer`)** interaktif + legenda warna kursi + tombol preset kamera & tombol **"Lihat dari Kursi"**.
     * **Kanan (Lebar ~35%):** Panel pemilihan tier & ringkasan pesanan: daftar tier (harga IDR + estimasi ETH, sisa kuota, label *Seated* / *Standing*), detail kursi yang dipilih (misal `Kursi: VIP-A04` atau `Area: Festival Standing (Nomor Otomatis)`), catatan `0 ETH — hanya gas fee Sepolia`, dan tombol **Beli Tiket Sekarang**.

3. **Tiket Saya (`my-tickets/page.tsx`):**
   * Kartu **E-Ticket / Boarding Pass** menampilkan Nama Konser, Tier, **Nomor Kursi / Zona Standing** (mencolok dengan `font-mono`), harga beli IDR, dan badge status (`Aktif`, `Sedang Dijual`, `Sudah Dipakai`).
   * **Tombol "Tampilkan QR Masuk":** Modal QR Code besar + nomor seri `#ID` + nomor kursi.
   * **Tombol "Jual di Pasar Resale":** Modal input harga resale dalam **IDR** dengan label batas maksimal (`Maksimal: Rp [Harga Asli]`) dan validasi di form & Smart Contract.
   * **Tombol "Batalkan Penjualan":** Muncul jika `isForSale == true`.

4. **Pasar Resale Resmi (`resale/page.tsx`):**
   * Header dengan badge **"100% Anti-Calo — Harga Dijamin ≤ Harga Asli"**.
   * Daftar tiket resale menampilkan Nama Konser, Kategori Tier, **Nomor Kursi / Standing**, alamat penjual, perbandingan *Harga Asli IDR* vs *Harga Resale IDR* (+ estimasi ETH), dan tombol **Beli Tiket Resale (Gas Fee Only)**.

5. **Panel Panitia (`organizer/page.tsx`):**
   Terbagi menjadi 3 sub-tab bersih:
   * **Tab 1 — Buat Konser & Zona Tier:** Form buat konser baru (default venue bisa diisi `"Stadion Utama Gelora Bung Karno (GBK)"` + preset poster) + Form tambah tier dengan pilihan **Zona 3D** (`VIP`, `FESTIVAL`, `CAT1`, `CAT2`) yang otomatis mengatur flag `isStanding` (`FESTIVAL` = Standing, lainnya = Seated) serta input harga dalam **IDR**.
   * **Tab 2 — Konser Saya & Laporan Omzet:** Daftar konser buatan panitia, tombol **Buka / Tutup Penjualan (`setEventActive`)**, statistik kursi terjual per tier, dan total **Omzet Tercatat On-Chain (IDR)**.
   * **Tab 3 — Gate Scanner (Verifikasi Masuk):** Kamera pemindai (`html5-qrcode`) + opsi *Input Ticket ID Manual* + Panel Hasil Verifikasi *real-time* (termasuk validasi nomor kursi & anti-screenshot) + tombol **Konfirmasi Check-In**.

---

## 7. Struktur Direktori Lengkap

```text
ticketing/
├── DESIGN.md
├── blockchain/
│   ├── contracts/
│   │   └── ConcertTicket.sol
│   ├── test/
│   │   └── ConcertTicket.ts
│   ├── scripts/
│   │   └── deploy.ts
│   ├── hardhat.config.ts
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx
    │   │   ├── globals.css
    │   │   ├── page.tsx                        # Katalog Konser
    │   │   ├── events/[id]/page.tsx            # Detail Konser + 3D Stadium Seat Picker
    │   │   ├── my-tickets/page.tsx             # E-Ticket, QR Modal & Jual Resale (IDR)
    │   │   ├── resale/page.tsx                 # Pasar Official Resale
    │   │   └── organizer/page.tsx              # Buat Event, Toggle Status, Laporan & QR Scanner
    │   ├── components/
    │   │   ├── Navbar.tsx
    │   │   ├── EventCard.tsx
    │   │   ├── TicketCard.tsx
    │   │   ├── QRModal.tsx
    │   │   ├── ResaleModal.tsx
    │   │   ├── QRScanner.tsx
    │   │   ├── Toast.tsx
    │   │   └── stadium/
    │   │       ├── Stadium3DViewer.tsx         # Wrapper dynamic client-side Canvas + HUD controls
    │   │       └── StadiumScene.tsx            # Scene Three.js GBK (Stage, VIP, Festival, CAT1, CAT2)
    │   ├── context/
    │   │   └── Web3Context.tsx                 # Manajemen MetaMask, Signer, Public RPC, Network Check
    │   └── lib/
    │       ├── contract.ts                     # Contract Address, Chain ID, ABI
    │       ├── abi.json                        # Salinan ABI hasil compile Hardhat
    │       ├── currency.ts                     # Format IDR & estimasi kurs ETH
    │       ├── stadiumLayout.ts                # Generator koordinat 3D kursi & zona stadion GBK
    │       └── format.ts                       # Helper shortenAddress, parseError
    ├── next.config.ts
    └── package.json
```

---

## 8. Matriks Pengujian (`blockchain/test/ConcertTicket.ts`)

Seluruh skenario berikut **wajib** diimplementasikan dan lulus (`passing`) pada unit test Mocha + Ethers.js:

| No | Kategori Uji | Skenario | Hasil yang Diharapkan |
| :--- | :--- | :--- | :--- |
| 1 | Event & Tier | Panitia membuat konser dan menambahkan tier Seated (`VIP`) & Standing (`FESTIVAL`) | Tersimpan benar, `getEventTiers` mengembalikan 2 tier lengkap dengan `zoneCode` & `isStanding` |
| 2 | Access Control | Akun bukan panitia mencoba menambah tier atau mengubah status konser orang lain | **Revert** (akses ditolak) |
| 3 | Pembelian Seated | Penonton A membeli 1 tiket `VIP` dengan kursi `"VIP-A01"` (0 ETH) | Tiket tercetak dengan `seatNumber == "VIP-A01"`, `isSeatTaken == true`, `getTakenSeats` berisi `"VIP-A01"`, `totalRevenueIdr` bertambah |
| 4 | Pembelian Standing | Penonton A membeli 1 tiket `FESTIVAL` (`isStanding == true`) | Nomor antrean otomatis tercetak (misal `"FESTIVAL-1"`), `walletEventTicketCount == 2` |
| 5 | **Anti-Double-Booking** | Penonton B mencoba membeli kursi `"VIP-A01"` yang sudah dibeli Penonton A | **Revert** (kursi sudah dipesan) |
| 6 | Validasi Kursi Kosong | Penonton B mencoba membeli tier Seated (`VIP`) dengan `seatNumber == ""` | **Revert** (nomor kursi wajib dipilih) |
| 7 | **Anti-Borong** | Penonton A mencoba membeli tiket ke-3 di konser yang sama | **Revert** (melebihi batas 2 tiket/wallet) |
| 8 | Kuota & Status Event | Pembeli membeli tiket saat `sold == maxSupply` atau saat `isActive == false` | **Revert** (kuota habis / penjualan ditutup) |
| 9 | **Anti-Calo** | Penonton A mendaftarkan resale di atas `priceIdr` asli tier | **Revert** (melebihi harga asli) |
| 10 | Resale Sukses | Penonton A jual resale $\le$ harga asli IDR, Penonton B membelinya (0 ETH) | Kepemilikan & kursi `"VIP-A01"` pindah ke B, `count[A]` turun jadi 1, `count[B]` naik jadi 1 |
| 11 | Batal Resale | Penonton A mendaftarkan tiket lalu memanggil `cancelResale` | `isForSale` kembali `false`, `resalePriceIdr == 0` |
| 12 | Resale Limit | Penonton C (sudah punya 2 tiket) mencoba beli tiket resale di konser sama | **Revert** (batas 2 tiket tetap berlaku di pasar resale) |
| 13 | Resale Guard | Penonton A mencoba membeli tiket resale miliknya sendiri | **Revert** |
| 14 | Gate Check-In | Panitia memanggil `checkInTicket` pada tiket valid milik B | `isUsed` menjadi `true`, event `TicketCheckedIn` terpancar |
| 15 | **Anti-Duplikat** | Panitia memanggil `checkInTicket` kedua kali pada tiket yang sama | **Revert** (tiket sudah dipakai) |
| 16 | Check-In Guard | Panitia mencoba check-in tiket berstatus `isForSale` atau akun non-panitia memanggil `checkInTicket` | **Revert** |

---

## 9. Rencana Eksekusi Bertahap & Kriteria Selesai

> **Catatan Teknis Penting:**
> * Periksa versi Hardhat yang terpasang di folder `blockchain/` (jika menggunakan **Hardhat v3**, pastikan sintaks `hardhat.config.ts`, plugin `@nomicfoundation/hardhat-toolbox-mocha-ethers`, dan cara penulisan test/script mengikuti standar Hardhat v3).
> * Pastikan Next.js `next.config.ts` mengizinkan gambar eksternal (`images: { unoptimized: true }`).
> * Komponen `Stadium3DViewer.tsx` (Three.js) dan `QRScanner.tsx` (`html5-qrcode`) wajib dijalankan secara *client-side only* (`"use client"` + `dynamic(..., { ssr: false })` untuk kanvas 3D) dan membersihkan resource saat *unmount*.

### Fase 1: Smart Contract & Unit Testing (`blockchain/`)
* **Tugas:**
  1. Inisialisasi folder `blockchain/` dengan Hardhat.
  2. Tulis `contracts/ConcertTicket.sol` sesuai Bagian 4 (model 0 ETH IDR, zona stadion, seated anti-double-booking & standing auto-numbering).
  3. Tulis seluruh 16 skenario uji di `test/ConcertTicket.ts` sesuai Bagian 8.
  4. Jalankan `npx hardhat compile` dan `npx hardhat test`.
* **Kriteria Selesai (DoD):** Compile 0 error/warning kritis dan seluruh 16 unit test lulus 100%.

### Fase 2: Konfigurasi Deployment Ethereum Sepolia (`blockchain/`)
* **Tugas:**
  1. Siapkan konfigurasi jaringan `sepolia` di `hardhat.config.ts` (`SEPOLIA_RPC_URL` & `PRIVATE_KEY` dari `.env`).
  2. Buat `.env.example` dan pastikan `.env` tercantum di `.gitignore`.
  3. Buat `scripts/deploy.ts` yang men-deploy `ConcertTicket`, mencetak `CONTRACT_ADDRESS`, dan menyalin ABI terbaru ke `frontend/src/lib/abi.json`.
* **Kriteria Selesai (DoD):** Simulasi deploy di jaringan lokal Hardhat sukses tanpa error dan siap dijalankan ke `--network sepolia`.

### Fase 3: Pengembangan Frontend Web3, 3D Stadium GBK & QR Scanner (`frontend/`)
* **Tugas:**
  1. Inisialisasi Next.js (App Router, TypeScript, Tailwind CSS) di folder `frontend/`.
  2. Install dependensi: `ethers`, `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`, `qrcode.react`, `html5-qrcode`, dan `lucide-react`.
  3. Implementasikan `Web3Context.tsx`, `lib/contract.ts`, `lib/currency.ts`, `lib/stadiumLayout.ts`, `lib/format.ts`, seluruh komponen UI (termasuk `Stadium3DViewer.tsx` & `StadiumScene.tsx`), dan kelima halaman sesuai Bagian 5 & 6.
  4. Pastikan aplikasi berjalan mulus dalam mode *read-only* sebelum wallet terhubung.
* **Kriteria Selesai (DoD):** `npm run build` di folder `frontend/` sukses tanpa error TypeScript maupun ESLint, dan 3D Stadium + seluruh halaman merender dengan bersih di `localhost:3000`.

### Fase 4: Integrasi Sepolia & Verifikasi End-to-End
* **Tugas:**
  1. User mengisi `.env` di `blockchain/` dan menjalankan deploy ke Ethereum Sepolia.
  2. Masukkan alamat kontrak Sepolia ke `frontend/.env.local` (`NEXT_PUBLIC_CONTRACT_ADDRESS`).
  3. Uji penuh alur: Buat Konser GBK -> Tambah Tier (`VIP`, `FESTIVAL`, `CAT1`, `CAT2`) -> Pilih Kursi di 3D Stadion & Beli Tiket (0 ETH + gas fee) -> Tes Anti-Double-Booking -> Tes Beli Festival Standing -> Tes Penolakan Tiket ke-3 -> Tes Penolakan Resale di Atas Harga Asli IDR -> Jual & Beli Resale -> Tampilkan QR Code -> Scan QR di Panel Panitia -> Konfirmasi Check-In On-Chain -> Tes Penolakan Scan Kedua.
