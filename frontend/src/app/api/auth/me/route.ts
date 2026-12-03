import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/serverAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isAddress } from "ethers";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ profile: auth.profile });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await req.json();
    const updates: Record<string, unknown> = {};

    if (typeof body.full_name === "string" && body.full_name.trim()) {
      updates.full_name = body.full_name.trim();
    }

    if (typeof body.wallet_address === "string") {
      const addr = body.wallet_address.trim();
      if (addr && !isAddress(addr)) {
        return NextResponse.json(
          { error: "Alamat wallet Ethereum tidak valid." },
          { status: 400 }
        );
      }
      updates.wallet_address = addr || null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ profile: auth.profile });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", auth.userId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Sinkronkan wallet panitia pada konser yang ditugaskan kepadanya
    if (typeof updates.wallet_address === "string" && updates.wallet_address) {
      await supabase
        .from("events")
        .update({ organizer_wallet: updates.wallet_address })
        .eq("organizer_id", auth.userId);
    }

    return NextResponse.json({ profile: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal update profil." },
      { status: 500 }
    );
  }
}
