# PLAN.md — Rencana Upgrade Hybrid (Supabase + Sepolia), Peran Admin/Panitia & 3D Stadion GBK

> Dokumen ini menyimpan rencana lengkap yang sudah disepakati untuk dieksekusi pada sesi berikutnya.

---

## 1. Status Saat Ini (Sudah Selesai)
- [x] **Smart Contract Hybrid** ([blockchain/contracts/ConcertTicket.sol](file:///home/flyyy/ticketing/blockchain/contracts/ConcertTicket.sol)):
  - Fokus pada pencetakan tiket (`buyTicket` dengan **ECDSA Voucher** dari backend), kunci kursi 3D (`isSeatTaken`), auto-numbering `FESTIVAL` standing, anti-borong (maks. 2 tiket/wallet), pasar resale anti-calo ($\le$ harga asli IDR), dan verifikasi check-in QR (`checkInTicket`).
  - Mode **0 ETH** (hanya gas fee Sepolia), harga dicatat dalam **IDR**.
- [x] **Unit Test Hybrid** ([blockchain/test/ConcertTicket.ts](file:///home/flyyy/ticketing/blockchain/test/ConcertTicket.ts)): **11 / 11 passing**.
- [x] **ABI Terbaru Tersinkronisasi:** [frontend/src/lib/abi.json](file:///home/flyyy/ticketing/frontend/src/lib/abi.json).
- [x] **Draft Skema SQL Supabase:** [supabase/schema.sql](file:///home/flyyy/ticketing/supabase/schema.sql) *(akan ditambahkan constraint `unique(event_id, zone_code)` saat eksekusi)*.

---

## 2. Arsitektur Hybrid & Pembagian 3 Peran

| Peran | Autentikasi | Layer | Hak Akses Utama |
| :--- | :--- | :--- | :--- |
| **Admin** | Login Email & Password (Supabase Auth, `role = 'admin'`) | Web2 (Gratis, 0 MetaMask) | Halaman `/admin`: membuat & menghapus konser, **menugaskan (assign) Panitia** ke konser, buka/tutup konser, dan mengaktifkan/menonaktifkan akun Panitia. |
| **Panitia (Organizer)** | Login Email & Password (Supabase Auth, `role = 'organizer'`) + Wallet Sepolia | Web2 (Kelola) + Web3 (Check-In) | Halaman `/organizer`: melihat konser yang ditugaskan Admin, mengelola kategori & zona 3D GBK (`VIP`, `FESTIVAL`, `CAT1`, `CAT2`) termasuk tombol cepat **"Isi 4 Zona Default GBK"**, memantau laporan omzet IDR on-chain, dan menjalankan **Gate Scanner (QR Check-In on-chain)**. |
| **Penonton (Attendee)** | Connect MetaMask Wallet (tanpa daftar email) | Web2 (Baca) + Web3 (Transaksi) | Jelajah konser (`/`), pilih kursi 3D GBK (`/events/[id]`), beli tiket on-chain via *ECDSA Voucher* (0 ETH + gas fee Sepolia), E-Ticket + QR Code (`/my-tickets`), dan Pasar Resale Anti-Calo (`/resale`). |

---

## 3. Penyempurnaan Teknis & Keamanan yang Disepakati
1. **Constraint Database Supabase (`supabase/schema.sql`):**
   - Tambahkan `unique(event_id, zone_code)` pada tabel `ticket_tiers` agar 1 konser hanya memiliki 1 tier per zona 3D.
   - Validasi `max_supply` sesuai kapasitas kursi 3D (`VIP` maks. 40, `CAT1` maks. 72, `CAT2` maks. 96; `FESTIVAL` standing bebas).
2. **Registrasi Panitia Praktis untuk Demo:**
   - Endpoint `POST /api/auth/register` memakai `supabaseAdmin.auth.admin.createUser({ email_confirm: true })` sehingga akun Panitia langsung bisa login tanpa perlu verifikasi inbox email.
   - Form daftar & profil Panitia dilengkapi tombol **"Isi Otomatis dari MetaMask"** untuk mengisi alamat wallet `0x...`.
3. **Verifikasi Token Server-Side:**
   - Semua API sensitif (`/api/admin/*`, `POST/PATCH/DELETE /api/events`, `POST/DELETE /api/events/[id]/tiers`) mewajibkan header `Authorization: Bearer <access_token>` yang diverifikasi via `supabaseAdmin.auth.getUser(token)` + pengecekan `profiles.role` dan `profiles.is_active`.
4. **Laporan Omzet On-Chain Real-Time:**
   - Dashboard Admin & Panitia menggabungkan metadata konser/tier dari Supabase dengan `tierSoldCount` & `eventRevenueIdr` langsung dari Smart Contract Sepolia.

---

## 4. Rencana Upgrade 3D Stadion GBK & Perbaikan Bug
1. **Fix Bug React 19 `<Html>` (`Attempted to synchronously unmount a root...`):**
   - Hapus seluruh `<Html>` dari `@react-three/drei` di dalam `<Canvas>` ([StadiumScene.tsx](file:///home/flyyy/ticketing/frontend/src/components/stadium/StadiumScene.tsx)).
   - Ganti label 3D (`MAIN STAGE • GBK`, `FESTIVAL (STANDING)`) dengan WebGL murni (`<Text>` / `CanvasTexture`).
   - Pindahkan tooltip hover kursi ke HUD overlay React normal di luar `<Canvas>` ([Stadium3DViewer.tsx](file:///home/flyyy/ticketing/frontend/src/components/stadium/Stadium3DViewer.tsx)).
2. **Desain Kursi Stadion Realistis (Non-Kotak, Tetap 60 FPS):**
   - Gunakan 3 `InstancedMesh` tersinkronisasi per kursi: **dudukan (*seat pan*)**, **sandaran punggung miring (*backrest*)** yang selalu menghadap ke panggung, dan **rangka/kaki kursi metalik gelap**.
   - Tambahkan celah lorong (*aisles*) antar sektor Timur–Utara–Barat.
3. **Perbaikan Akurasi "Intip View ke Panggung" (*View from Seat*):**
   - Letakkan kamera tepat pada ketinggian mata penonton (`y + 1.45`, sedikit maju di depan sandaran) menghadap tepat ke tengah layar LED panggung (`[0, 3.8, -13]`).
   - Sesuaikan `fov` (~`58°`) & `minDistance` saat mode *Seat View*, serta tampilkan banner *"Sedang mengintip dari kursi [ID]"* + tombol **"Kembali ke Overview Stadion"**.
4. **Visual Stadion GBK Konser Malam yang Lebih Hidup:**
   - Atap temu gelang GBK dengan rusuk rangka baja melingkar (*radial roof ribs*) & lampu sorot stadion (*floodlights*).
   - Layar LED panggung menggunakan `CanvasTexture` grafis konser + judul konser + berkas sorotan lampu panggung (*volumetric light cones* transparan).
   - Tribun bertingkat (*stepped tiers*) dengan railing pembatas + barikade antara VIP & area **Festival Standing**.
5. **Quick Seat Picker untuk Pengguna Mobile:**
   - Tambahkan daftar chip/dropdown nomor kursi tersedia di panel kanan halaman detail konser yang tersinkronisasi dengan highlight kursi di 3D.

---

## 5. Daftar Eksekusi Besok (Step-by-Step)
- [ ] **Langkah 1:** Update [supabase/schema.sql](file:///home/flyyy/ticketing/supabase/schema.sql) (tambah `unique(event_id, zone_code)`).
- [ ] **Langkah 2:** Install `@supabase/supabase-js` di `frontend/`.
- [ ] **Langkah 3:** Buat helper Supabase & Auth (`src/lib/supabaseClient.ts`, `src/lib/supabaseAdmin.ts`, `src/lib/serverAuth.ts`, `src/context/AuthContext.tsx`).
- [ ] **Langkah 4:** Buat Next.js API Routes:
  - `POST /api/auth/register` & `GET/PATCH /api/auth/me`
  - `GET/PATCH /api/admin/organizers`
  - `GET/POST /api/events` & `GET/PATCH/DELETE /api/events/[id]`
  - `POST/DELETE /api/events/[id]/tiers` (termasuk preset 4 zona GBK)
  - `POST /api/tickets/authorize` (penerbit *ECDSA Voucher*)
- [ ] **Langkah 5:** Buat halaman `/login` dan `/admin`, serta update `/organizer`, `/`, `/events/[id]`, `/my-tickets`, `/resale`, dan `Navbar.tsx`.
- [ ] **Langkah 6:** Upgrade total [stadiumLayout.ts](file:///home/flyyy/ticketing/frontend/src/lib/stadiumLayout.ts), [StadiumScene.tsx](file:///home/flyyy/ticketing/frontend/src/components/stadium/StadiumScene.tsx), dan [Stadium3DViewer.tsx](file:///home/flyyy/ticketing/frontend/src/components/stadium/Stadium3DViewer.tsx) (fix bug `<Html>`, kursi 3D realistis, atap & lampu GBK, fix *View from Seat*, + quick seat picker).
- [ ] **Langkah 7:** Verifikasi `npm run build` (0 error TypeScript & ESLint).
- [ ] **Langkah 8 (Oleh User):**
  1. Jalankan `supabase/schema.sql` di Supabase SQL Editor.
  2. Deploy ulang kontrak Hybrid: `cd blockchain && npm run deploy:sepolia`.
  3. Isi `frontend/.env.local` (`NEXT_PUBLIC_CONTRACT_ADDRESS`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VOUCHER_SIGNER_PRIVATE_KEY`).
  4. Jalankan `cd frontend && npm run dev` dan uji seluruh alur Admin -> Panitia -> Penonton 3D GBK -> Resale -> Gate Scanner!
