import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/serverAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { invalidateEventsCache } from "@/lib/eventsCache";
import { ZONE_MAX_CAPACITY } from "@/lib/contract";
import { StadiumZoneCode } from "@/lib/types";

const DEFAULT_GBK_TIERS: Array<{
  tier_name: string;
  zone_code: StadiumZoneCode;
  is_standing: boolean;
  price_idr: number;
  max_supply: number;
}> = [
  {
    tier_name: "VIP Floor",
    zone_code: "VIP",
    is_standing: false,
    price_idr: 2_500_000,
    max_supply: 40,
  },
  {
    tier_name: "Festival Standing",
    zone_code: "FESTIVAL",
    is_standing: true,
    price_idr: 1_200_000,
    max_supply: 200,
  },
  {
    tier_name: "CAT 1 Tribun Bawah",
    zone_code: "CAT1",
    is_standing: false,
    price_idr: 950_000,
    max_supply: 72,
  },
  {
    tier_name: "CAT 2 Tribun Atas",
    zone_code: "CAT2",
    is_standing: false,
    price_idr: 600_000,
    max_supply: 96,
  },
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["admin", "organizer"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await context.params;
    const eventId = Number(id);
    const supabase = getSupabaseAdmin();

    const { data: ev, error: evErr } = await supabase
      .from("events")
      .select("id, organizer_id")
      .eq("id", eventId)
      .single();

    if (evErr || !ev) {
      return NextResponse.json({ error: "Konser tidak ditemukan." }, { status: 404 });
    }

    if (auth.profile.role === "organizer" && ev.organizer_id !== auth.userId) {
      return NextResponse.json(
        { error: "Anda bukan panitia yang ditugaskan untuk konser ini." },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Opsi 1 klik: isi 4 zona default GBK sekaligus
    if (body.preset === "GBK_DEFAULT") {
      const rows = DEFAULT_GBK_TIERS.map((t) => ({ ...t, event_id: eventId }));
      const { data, error } = await supabase
        .from("ticket_tiers")
        .upsert(rows, { onConflict: "event_id,zone_code" })
        .select("*");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      invalidateEventsCache();
      return NextResponse.json({ tiers: data }, { status: 201 });
    }

    const tierName = String(body.tierName || "").trim();
    const zoneCode = String(body.zoneCode || "").toUpperCase() as StadiumZoneCode;
    const priceIdr = Number(body.priceIdr);
    const maxSupply = Number(body.maxSupply);

    if (!["VIP", "FESTIVAL", "CAT1", "CAT2"].includes(zoneCode)) {
      return NextResponse.json(
        { error: "Kode zona tidak valid (harus VIP, FESTIVAL, CAT1, atau CAT2)." },
        { status: 400 }
      );
    }

    if (!tierName || !Number.isFinite(priceIdr) || priceIdr <= 0 || !Number.isInteger(maxSupply) || maxSupply <= 0) {
      return NextResponse.json(
        { error: "Nama kategori, harga IDR (> 0), dan kuota (> 0) wajib valid." },
        { status: 400 }
      );
    }

    const maxAllowed = ZONE_MAX_CAPACITY[zoneCode];
    if (maxSupply > maxAllowed) {
      return NextResponse.json(
        {
          error: `Kuota zona ${zoneCode} maksimal ${maxAllowed} sesuai kapasitas kursi 3D Stadion GBK.`,
        },
        { status: 400 }
      );
    }

    const isStanding = zoneCode === "FESTIVAL";

    const { data, error } = await supabase
      .from("ticket_tiers")
      .upsert(
        {
          event_id: eventId,
          tier_name: tierName,
          zone_code: zoneCode,
          is_standing: isStanding,
          price_idr: priceIdr,
          max_supply: maxSupply,
        },
        { onConflict: "event_id,zone_code" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    invalidateEventsCache();
    return NextResponse.json({ tier: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan kategori tiket." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["admin", "organizer"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await context.params;
    const eventId = Number(id);
    const tierId = Number(req.nextUrl.searchParams.get("tierId"));
    if (!Number.isInteger(tierId) || tierId <= 0) {
      return NextResponse.json({ error: "tierId tidak valid." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: ev } = await supabase
      .from("events")
      .select("id, organizer_id")
      .eq("id", eventId)
      .single();

    if (!ev) {
      return NextResponse.json({ error: "Konser tidak ditemukan." }, { status: 404 });
    }
    if (auth.profile.role === "organizer" && ev.organizer_id !== auth.userId) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }

    const { error } = await supabase
      .from("ticket_tiers")
      .delete()
      .eq("id", tierId)
      .eq("event_id", eventId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    invalidateEventsCache();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus kategori." },
      { status: 500 }
    );
  }
}
