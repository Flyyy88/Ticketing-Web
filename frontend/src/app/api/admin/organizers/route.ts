import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/serverAuth";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isAddress } from "ethers";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ users: data || [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat akun." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  // Hanya Admin yang berwenang mendaftarkan akun Panitia baru
  const auth = await requireAuth(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await req.json();
    const fullName = String(body.fullName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const walletAddress = String(body.walletAddress || "").trim();

    if (!fullName || !email || password.length < 6) {
      return NextResponse.json(
        {
          error:
            "Nama lengkap, email valid, dan password minimal 6 karakter wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (walletAddress && !isAddress(walletAddress)) {
      return NextResponse.json(
        { error: "Format alamat wallet Ethereum (0x...) tidak valid." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "Gagal membuat akun panitia." },
        { status: 400 }
      );
    }

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .insert({
        id: created.user.id,
        email,
        full_name: fullName,
        role: "organizer",
        wallet_address: walletAddress || null,
        is_active: true,
      })
      .select("*")
      .single();

    if (profErr) {
      await supabase.auth.admin.deleteUser(created.user.id);
      return NextResponse.json(
        { error: `Gagal menyimpan profil panitia: ${profErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ user: profile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membuat akun." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAuth(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await req.json();
    const targetId = String(body.id || "");
    if (!targetId) {
      return NextResponse.json(
        { error: "ID akun wajib diisi." },
        { status: 400 }
      );
    }
    if (targetId === auth.userId && body.is_active === false) {
      return NextResponse.json(
        { error: "Admin tidak dapat menonaktifkan akunnya sendiri." },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.is_active === "boolean") {
      updates.is_active = body.is_active;
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", targetId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ user: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengubah status akun." },
      { status: 500 }
    );
  }
}
