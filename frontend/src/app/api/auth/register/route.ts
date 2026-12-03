import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Registrasi publik ditutup. Akun Panitia hanya dapat dibuat oleh Admin melalui Panel Admin.",
    },
    { status: 403 }
  );
}
