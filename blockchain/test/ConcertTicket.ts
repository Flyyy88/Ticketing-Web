import { expect } from "chai";
import { ethers } from "hardhat";
import { ConcertTicket } from "../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("ConcertTicket (Hybrid Web2 + Web3) — ECDSA Voucher, Anti-Calo & 3D Seats", function () {
  let contract: ConcertTicket;
  let contractAddress: string;
  let admin: HardhatEthersSigner;
  let voucherSigner: HardhatEthersSigner;
  let organizer: HardhatEthersSigner;
  let buyerA: HardhatEthersSigner;
  let buyerB: HardhatEthersSigner;
  let buyerC: HardhatEthersSigner;
  let otherUser: HardhatEthersSigner;

  const VIP_PRICE_IDR = 2_500_000n;
  const FESTIVAL_PRICE_IDR = 1_200_000n;

  async function createSignedVoucher(
    buyer: HardhatEthersSigner,
    overrides: Partial<ConcertTicket.BuyVoucherStruct> = {},
    signer: HardhatEthersSigner = voucherSigner
  ) {
    const block = await ethers.provider.getBlock("latest");
    const deadline = BigInt((block?.timestamp ?? Math.floor(Date.now() / 1000)) + 600);
    const network = await ethers.provider.getNetwork();

    const voucher: ConcertTicket.BuyVoucherStruct = {
      eventId: 1n,
      tierId: 1n,
      tierName: "VIP Floor",
      zoneCode: "VIP",
      isStanding: false,
      seatNumber: "VIP-A01",
      priceIdr: VIP_PRICE_IDR,
      maxSupply: 2n,
      organizer: organizer.address,
      deadline,
      ...overrides,
    };

    const abiCoder = ethers.AbiCoder.defaultAbiCoder();
    const stringsHash = ethers.keccak256(
      abiCoder.encode(
        ["string", "string", "string"],
        [voucher.tierName, voucher.zoneCode, voucher.seatNumber]
      )
    );
    const encoded = abiCoder.encode(
      [
        "uint256",
        "address",
        "address",
        "uint256",
        "uint256",
        "bytes32",
        "bool",
        "uint256",
        "uint256",
        "address",
        "uint256",
      ],
      [
        network.chainId,
        contractAddress,
        buyer.address,
        voucher.eventId,
        voucher.tierId,
        stringsHash,
        voucher.isStanding,
        voucher.priceIdr,
        voucher.maxSupply,
        voucher.organizer,
        voucher.deadline,
      ]
    );

    const digest = ethers.keccak256(encoded);
    const signature = await signer.signMessage(ethers.getBytes(digest));
    return { voucher, signature };
  }

  beforeEach(async function () {
    [admin, voucherSigner, organizer, buyerA, buyerB, buyerC, otherUser] =
      await ethers.getSigners();
    const Factory = await ethers.getContractFactory("ConcertTicket");
    contract = (await Factory.connect(admin).deploy(
      voucherSigner.address
    )) as ConcertTicket;
    await contract.waitForDeployment();
    contractAddress = await contract.getAddress();
  });

  it("1. Inisialisasi: owner dan voucherSigner tersetting dengan benar", async function () {
    expect(await contract.owner()).to.equal(admin.address);
    expect(await contract.voucherSigner()).to.equal(voucherSigner.address);
  });

  it("2. Keamanan Voucher: Ditolak jika ditandatangani oleh signer palsu atau sudah kedaluwarsa", async function () {
    const fake = await createSignedVoucher(buyerA, {}, otherUser);
    await expect(
      contract.connect(buyerA).buyTicket(fake.voucher, fake.signature)
    ).to.be.revertedWith("Tanda tangan otorisasi pembelian tidak valid");

    const expired = await createSignedVoucher(buyerA, { deadline: 1n });
    await expect(
      contract.connect(buyerA).buyTicket(expired.voucher, expired.signature)
    ).to.be.revertedWith("Voucher pembelian sudah kedaluwarsa, silakan coba lagi");
  });

  it("3. Pembelian Seated: Penonton A membeli kursi VIP-A01 (0 ETH) dengan voucher sah", async function () {
    const { voucher, signature } = await createSignedVoucher(buyerA, {
      seatNumber: "VIP-A01",
    });

    await expect(contract.connect(buyerA).buyTicket(voucher, signature))
      .to.emit(contract, "TicketPurchased")
      .withArgs(1, 1, 1, "VIP-A01", buyerA.address, VIP_PRICE_IDR);

    const ticket = await contract.getTicket(1);
    expect(ticket.seatNumber).to.equal("VIP-A01");
    expect(ticket.owner).to.equal(buyerA.address);
    expect(ticket.originalPriceIdr).to.equal(VIP_PRICE_IDR);
    expect(ticket.organizer).to.equal(organizer.address);

    expect(await contract.getTakenSeats(1)).to.deep.equal(["VIP-A01"]);
    expect(await contract.eventRevenueIdr(1)).to.equal(VIP_PRICE_IDR);
    expect(await contract.getTierSoldCounts(1, [1, 2])).to.deep.equal([1n, 0n]);
  });

  it("4. Pembelian Standing: Penonton A membeli FESTIVAL Standing -> auto-number FESTIVAL-1", async function () {
    const { voucher, signature } = await createSignedVoucher(buyerA, {
      tierId: 2n,
      tierName: "Festival Standing",
      zoneCode: "FESTIVAL",
      isStanding: true,
      seatNumber: "",
      priceIdr: FESTIVAL_PRICE_IDR,
      maxSupply: 10n,
    });

    await expect(contract.connect(buyerA).buyTicket(voucher, signature))
      .to.emit(contract, "TicketPurchased")
      .withArgs(1, 1, 2, "FESTIVAL-1", buyerA.address, FESTIVAL_PRICE_IDR);

    const ticket = await contract.getTicket(1);
    expect(ticket.seatNumber).to.equal("FESTIVAL-1");
    expect(ticket.isStanding).to.equal(true);
  });

  it("5. Anti-Double-Booking: Penonton B ditolak membeli kursi VIP-A01 yang sudah diambil", async function () {
    const a = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01" });
    await contract.connect(buyerA).buyTicket(a.voucher, a.signature);

    const b = await createSignedVoucher(buyerB, { seatNumber: "VIP-A01" });
    await expect(
      contract.connect(buyerB).buyTicket(b.voucher, b.signature)
    ).to.be.revertedWith("Kursi ini sudah dipesan penonton lain");
  });

  it("6. Anti-Borong: Penonton A ditolak saat mencoba membeli tiket ke-3 di konser sama", async function () {
    const v1 = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01" });
    await contract.connect(buyerA).buyTicket(v1.voucher, v1.signature);

    const v2 = await createSignedVoucher(buyerA, {
      tierId: 2n,
      zoneCode: "FESTIVAL",
      isStanding: true,
      seatNumber: "",
      priceIdr: FESTIVAL_PRICE_IDR,
      maxSupply: 10n,
    });
    await contract.connect(buyerA).buyTicket(v2.voucher, v2.signature);

    const v3 = await createSignedVoucher(buyerA, {
      tierId: 2n,
      zoneCode: "FESTIVAL",
      isStanding: true,
      seatNumber: "",
      priceIdr: FESTIVAL_PRICE_IDR,
      maxSupply: 10n,
    });
    await expect(
      contract.connect(buyerA).buyTicket(v3.voucher, v3.signature)
    ).to.be.revertedWith("Batas maksimal 2 tiket per wallet untuk konser ini");
  });

  it("7. Kuota Tier: Pembelian ditolak ketika tierSoldCount == maxSupply", async function () {
    const v1 = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01", maxSupply: 2n });
    const v2 = await createSignedVoucher(buyerB, { seatNumber: "VIP-A02", maxSupply: 2n });
    const v3 = await createSignedVoucher(buyerC, { seatNumber: "VIP-A03", maxSupply: 2n });

    await contract.connect(buyerA).buyTicket(v1.voucher, v1.signature);
    await contract.connect(buyerB).buyTicket(v2.voucher, v2.signature);

    await expect(
      contract.connect(buyerC).buyTicket(v3.voucher, v3.signature)
    ).to.be.revertedWith("Kuota tiket kategori ini sudah habis");
  });

  it("8. Anti-Calo Resale: Ditolak jika harga resale melebihi originalPriceIdr", async function () {
    const v1 = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01" });
    await contract.connect(buyerA).buyTicket(v1.voucher, v1.signature);

    await expect(
      contract.connect(buyerA).listTicketForResale(1, VIP_PRICE_IDR + 1n)
    ).to.be.revertedWith(
      "Anti-Calo: Harga resale tidak boleh melebihi harga asli tiket"
    );
  });

  it("9. Resale Sukses & Cancel: Kepemilikan dan kuota berpindah dengan benar", async function () {
    const v1 = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01" });
    await contract.connect(buyerA).buyTicket(v1.voucher, v1.signature);

    await contract.connect(buyerA).listTicketForResale(1, 2_000_000n);
    await contract.connect(buyerA).cancelResale(1);
    expect((await contract.getTicket(1)).isForSale).to.equal(false);

    await contract.connect(buyerA).listTicketForResale(1, 2_000_000n);
    await expect(contract.connect(buyerB).buyResaleTicket(1))
      .to.emit(contract, "TicketResold")
      .withArgs(1, buyerA.address, buyerB.address, 2_000_000n);

    expect((await contract.getTicket(1)).owner).to.equal(buyerB.address);
    expect(await contract.walletEventTicketCount(1, buyerA.address)).to.equal(0);
    expect(await contract.walletEventTicketCount(1, buyerB.address)).to.equal(1);
  });

  it("10. Resale Limit & Self-Buy Guard: Batas 2 tiket tetap berlaku & tidak bisa beli milik sendiri", async function () {
    const v1 = await createSignedVoucher(buyerA, { seatNumber: "VIP-A01" });
    await contract.connect(buyerA).buyTicket(v1.voucher, v1.signature);
    await contract.connect(buyerA).listTicketForResale(1, VIP_PRICE_IDR);

    await expect(
      contract.connect(buyerA).buyResaleTicket(1)
    ).to.be.revertedWith("Anda tidak dapat membeli tiket milik sendiri");

    const c1 = await createSignedVoucher(buyerC, {
      tierId: 2n,
      zoneCode: "FESTIVAL",
      isStanding: true,
      seatNumber: "",
      priceIdr: FESTIVAL_PRICE_IDR,
      maxSupply: 10n,
    });
    const c2 = await createSignedVoucher(buyerC, {
      tierId: 2n,
      zoneCode: "FESTIVAL",
      isStanding: true,
      seatNumber: "",
      priceIdr: FESTIVAL_PRICE_IDR,
      maxSupply: 10n,
    });
    await contract.connect(buyerC).buyTicket(c1.voucher, c1.signature);
    await contract.connect(buyerC).buyTicket(c2.voucher, c2.signature);

    await expect(
      contract.connect(buyerC).buyResaleTicket(1)
    ).to.be.revertedWith("Batas maksimal 2 tiket per wallet untuk konser ini");
  });

  it("11. Gate Check-In & Anti-Duplikat: Panitia sah check-in sekali, scan kedua & non-panitia ditolak", async function () {
    const v1 = await createSignedVoucher(buyerB, { seatNumber: "VIP-A01" });
    await contract.connect(buyerB).buyTicket(v1.voucher, v1.signature);

    await expect(
      contract.connect(otherUser).checkInTicket(1)
    ).to.be.revertedWith(
      "Hanya panitia konser terkait atau admin yang berwenang melakukan check-in"
    );

    await expect(contract.connect(organizer).checkInTicket(1)).to.emit(
      contract,
      "TicketCheckedIn"
    );

    await expect(
      contract.connect(organizer).checkInTicket(1)
    ).to.be.revertedWith("Tiket sudah pernah digunakan untuk masuk");
  });
});
