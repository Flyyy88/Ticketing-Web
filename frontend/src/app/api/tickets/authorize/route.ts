import { NextRequest, NextResponse } from "next/server";
import { AbiCoder, getBytes, isAddress, keccak256, Wallet } from "ethers";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { CONTRACT_ADDRESS, SEPOLIA_CHAIN_ID } from "@/lib/contract";

export async function POST(req: NextRequest) {
  try {
    const signerPrivateKey = process.env.VOUCHER_SIGNER_PRIVATE_KEY || "";
    if (!signerPrivateKey) {
      return NextResponse.json(
        {
          error:
            "VOUCHER_SIGNER_PRIVATE_KEY belum dikonfigurasi di frontend/.env.local.",
        },
        { status: 500 }
      );
    }

    if (!CONTRACT_ADDRESS || !isAddress(CONTRACT_ADDRESS)) {
      return NextResponse.json(
        {
          error:
            "NEXT_PUBLIC_CONTRACT_ADDRESS belum dikonfigurasi di frontend/.env.local.",
        },
        { status: 500 }
      );
    }

    const body = await req.json();
    const eventId = Number(body.eventId);
    const tierId = Number(body.tierId);
    const buyer = String(body.buyer || "").trim();
    const seatNumber = String(body.seatNumber || "").trim();

    if (!Number.isInteger(eventId) || !Number.isInteger(tierId) || !isAddress(buyer)) {
      return NextResponse.json(
        { error: "Parameter pembelian (eventId, tierId, buyer) tidak valid." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: ev, error: evErr } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .single();

    if (evErr || !ev) {
      return NextResponse.json({ error: "Konser tidak ditemukan." }, { status: 404 });
    }

    if (!ev.is_active) {
      return NextResponse.json(
        { error: "Penjualan tiket konser ini sedang ditutup." },
        { status: 400 }
      );
    }

    const { data: tier, error: tierErr } = await supabase
      .from("ticket_tiers")
      .select("*")
      .eq("id", tierId)
      .eq("event_id", eventId)
      .single();

    if (tierErr || !tier) {
      return NextResponse.json(
        { error: "Kategori tiket tidak ditemukan untuk konser ini." },
        { status: 404 }
      );
    }

    const finalSeat = tier.is_standing ? "" : seatNumber;
    if (!tier.is_standing && !finalSeat) {
      return NextResponse.json(
        { error: "Nomor kursi wajib dipilih untuk kategori Seated." },
        { status: 400 }
      );
    }

    if (!isAddress(ev.organizer_wallet)) {
      return NextResponse.json(
        { error: "Alamat wallet panitia konser belum valid." },
        { status: 500 }
      );
    }

    // Voucher berlaku 10 menit
    const deadline = Math.floor(Date.now() / 1000) + 600;
    const priceIdr = BigInt(tier.price_idr);

    const abiCoder = AbiCoder.defaultAbiCoder();
    const stringsHash = keccak256(
      abiCoder.encode(
        ["string", "string", "string"],
        [tier.tier_name, tier.zone_code, finalSeat]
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
        BigInt(SEPOLIA_CHAIN_ID),
        CONTRACT_ADDRESS,
        buyer,
        BigInt(eventId),
        BigInt(tierId),
        stringsHash,
        Boolean(tier.is_standing),
        priceIdr,
        BigInt(tier.max_supply),
        ev.organizer_wallet,
        BigInt(deadline),
      ]
    );

    const digest = keccak256(encoded);
    const signerWallet = new Wallet(signerPrivateKey);
    const signature = await signerWallet.signMessage(getBytes(digest));

    return NextResponse.json({
      voucher: {
        eventId,
        tierId,
        tierName: tier.tier_name,
        zoneCode: tier.zone_code,
        isStanding: Boolean(tier.is_standing),
        seatNumber: finalSeat,
        priceIdr: priceIdr.toString(),
        maxSupply: Number(tier.max_supply),
        organizer: ev.organizer_wallet,
        deadline,
      },
      signature,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menerbitkan voucher otorisasi pembelian.",
      },
      { status: 500 }
    );
  }
}
