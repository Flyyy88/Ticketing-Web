import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error("File frontend/.env.local tidak ditemukan.");
  }
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();

  const email = (process.argv[2] || "").trim().toLowerCase();
  const password = process.argv[3] || "";
  const fullName = process.argv[4] || "Administrator TiketChain";

  if (!email || password.length < 6) {
    console.error(
      'Cara pakai: node scripts/create-admin.mjs <email> <password_min_6_char> ["Nama Admin"]'
    );
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di frontend/.env.local."
    );
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Cek apakah user sudah ada di Supabase Auth
  const { data: listData, error: listErr } =
    await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  let userId = listData.users.find(
    (u) => u.email?.toLowerCase() === email
  )?.id;

  if (!userId) {
    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
    if (createErr || !created.user) {
      throw new Error(createErr?.message || "Gagal membuat user Admin.");
    }
    userId = created.user.id;
    console.log("Akun Auth Admin baru berhasil dibuat:", email);
  } else {
    console.log("Akun Auth sudah ada, mempromosikan menjadi Admin:", email);
  }

  const { error: upsertErr } = await supabase.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name: fullName,
      role: "admin",
      is_active: true,
    },
    { onConflict: "id" }
  );

  if (upsertErr) {
    throw new Error(`Gagal menyimpan profil Admin: ${upsertErr.message}`);
  }

  console.log("==========================================");
  console.log("SUKSES! Akun Admin siap digunakan:");
  console.log("Email   :", email);
  console.log("Role    : admin");
  console.log("Login di: http://localhost:3000/login");
  console.log("==========================================");
}

main().catch((err) => {
  console.error("ERROR:", err.message || err);
  process.exit(1);
});
