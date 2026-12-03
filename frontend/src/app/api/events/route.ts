import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/serverAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  getCachedEvents,
  invalidateEventsCache,
  setCachedEvents,
} from "@/lib/eventsCache";
import { isAddress } from "ethers";

export async function GET(req: NextRequest) {
  try {
    const organizerId = req.nextUrl.searchParams.get("organizerId");
    const cacheKey = organizerId ? `events:org:${organizerId}` : "events:all";

    const cached = getCachedEvents<unknown[]>(cacheKey);
    if (cached) {
      return NextResponse.json(
        { events: cached },
        { headers: { "X-Cache": "HIT" } }
      );
    }

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("events")
      .select("*, ticket_tiers(*), organizer:profiles(full_name, email, wallet_address)")
      .order("id", { ascending: false });

    if (organizerId) {
      query = query.eq("organizer_id", organizerId);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const events = data || [];
    setCachedEvents(cacheKey, events);

    return NextResponse.json(
      { events },
      { headers: { "X-Cache": "MISS" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar konser dari Supabase.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // Hanya Admin yang berwenang membuat konser baru
  const auth = await requireAuth(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const category = String(body.category || "Musik").trim();
    const venue = String(
      body.venue || "Stadion Utama Gelora Bung Karno (GBK)"
    ).trim();
    const date = String(body.date || "").trim();
    const imageUrl = String(body.imageUrl || "").trim();
    const organizerId = body.organizerId ? String(body.organizerId) : null;
    let organizerWallet = String(body.organizerWallet || "").trim();

    if (!name || !venue || !date) {
      return NextResponse.json(
        { error: "Nama konser, lokasi, dan tanggal wajib diisi." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    if (organizerId && !organizerWallet) {
      const { data: orgProfile } = await supabase
        .from("profiles")
        .select("wallet_address")
        .eq("id", organizerId)
        .single();
      if (orgProfile?.wallet_address) {
        organizerWallet = orgProfile.wallet_address;
      }
    }

    if (!organizerWallet || !isAddress(organizerWallet)) {
      return NextResponse.json(
        {
          error:
            "Alamat wallet Sepolia panitia wajib valid (0x...) untuk keperluan Gate Scanner Check-In.",
        },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("events")
      .insert({
        name,
        description,
        category,
        venue,
        date,
        image_url: imageUrl,
        organizer_id: organizerId,
        organizer_wallet: organizerWallet,
        is_active: true,
      })
      .select("*, ticket_tiers(*)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    invalidateEventsCache();
    return NextResponse.json({ event: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat konser." },
      { status: 500 }
    );
  }
}
