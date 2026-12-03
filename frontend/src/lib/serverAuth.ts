import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabaseAdmin";
import { UserProfile, UserRole } from "./types";

export interface AuthenticatedContext {
  userId: string;
  profile: UserProfile;
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<AuthenticatedContext | NextResponse> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return NextResponse.json(
      { error: "Sesi login tidak ditemukan. Silakan login terlebih dahulu." },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: "Token sesi tidak valid atau sudah kedaluwarsa." },
        { status: 401 }
      );
    }

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userData.user.id)
      .single();

    if (profErr || !profile) {
      return NextResponse.json(
        { error: "Profil akun tidak ditemukan di database." },
        { status: 403 }
      );
    }

    if (!profile.is_active) {
      return NextResponse.json(
        { error: "Akun Anda sedang dinonaktifkan oleh Admin." },
        { status: 403 }
      );
    }

    if (allowedRoles && !allowedRoles.includes(profile.role as UserRole)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki hak akses untuk fitur ini." },
        { status: 403 }
      );
    }

    return {
      userId: userData.user.id,
      profile: profile as UserProfile,
    };
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memverifikasi autentikasi server.",
      },
      { status: 500 }
    );
  }
}
