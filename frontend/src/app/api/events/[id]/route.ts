import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/serverAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { invalidateEventsCache } from "@/lib/eventsCache";
import { isAddress } from "ethers";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const eventId = Number(id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return NextResponse.json({ error: "ID konser tidak valid." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("events")
      .select("*, ticket_tiers(*), organizer:profiles(full_name, email, wallet_address)")
      .eq("id", eventId)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Konser tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ event: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat detail konser." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["admin", "organizer"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await context.params;
    const eventId = Number(id);
    const supabase = getSupabaseAdmin();

    const { data: existing, error: findErr } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .single();

    if (findErr || !existing) {
      return NextResponse.json({ error: "Konser tidak ditemukan." }, { status: 404 });
    }

    if (
      auth.profile.role === "organizer" &&
      existing.organizer_id !== auth.userId
    ) {
      return NextResponse.json(
        { error: "Anda bukan panitia yang ditugaskan untuk konser ini." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updates: Record<string, unknown> = {};

    if (typeof body.is_active === "boolean") {
      updates.is_active = body.is_active;
    }

    // Hanya Admin yang bisa mengubah penugasan panitia
    if (auth.profile.role === "admin") {
      if (body.organizer_id !== undefined) {
        updates.organizer_id = body.organizer_id || null;
      }
      if (typeof body.organizer_wallet === "string" && body.organizer_wallet.trim()) {
        if (!isAddress(body.organizer_wallet.trim())) {
          return NextResponse.json(
            { error: "Alamat wallet panitia tidak valid." },
            { status: 400 }
          );
        }
        updates.organizer_wallet = body.organizer_wallet.trim();
      }
    }

    const { data, error } = await supabase
      .from("events")
      .update(updates)
      .eq("id", eventId)
      .select("*, ticket_tiers(*)")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    invalidateEventsCache();
    return NextResponse.json({ event: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui konser." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await context.params;
    const eventId = Number(id);
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.from("events").delete().eq("id", eventId);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    invalidateEventsCache();
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus konser." },
      { status: 500 }
    );
  }
}
