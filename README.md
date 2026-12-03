# TICKETING

Platform pemesanan tiket konser **Hybrid Web2 & Web3** berbasis Ethereum Sepolia Testnet dan Supabase, dilengkapi **3D GBK Stadium Seat Picker**, pasar resale resmi anti-calo, bukti transaksi **Block Hash** on-chain, dan **QR Gate Validator**.

---

## Fitur Utama

### 1. 3D Stadium Seat Picker (Gelora Bung Karno)
- Visualisasi stadion 3D interaktif menggunakan Three.js (`@react-three/fiber` dan `@react-three/drei`) dengan 4 zona: **VIP**, **FESTIVAL (Standing)**, **CAT1**, dan **CAT2**.
- Fitur **Intip View ke Panggung** untuk melihat sudut pandang langsung dari kursi yang dipilih sebelum checkout.
- Status ketersediaan kursi disinkronkan secara langsung dengan smart contract (anti-double-booking).

### 2. Smart Contract Anti-Calo & Anti-Hoarding
- Dibangun dengan Solidity (`^0.8.20`) dan di-deploy pada jaringan **Ethereum Sepolia Testnet**.
- **Anti-Hoarding**: Maksimal **2 tiket per wallet per konser** yang ditegakkan langsung di level smart contract.
- **Anti-Double-Booking**: Setiap nomor kursi terkunci on-chain (`isSeatTaken`) dan zona standing (`FESTIVAL`) mendapat penomoran otomatis (`FESTIVAL-1`, dst.).
- **Anti-Scalping Resale**: Harga jual kembali di pasar resale dibatasi maksimal **100% dari harga asli (IDR)** oleh smart contract.
- **Otorisasi Hybrid ECDSA (`BuyVoucher`)**: Backend memverifikasi ketersediaan dan menandatangani voucher ECDSA sebelum user mengeksekusi minting tiket on-chain (transaksi 0 ETH, hanya biaya gas Sepolia).

### 3. Transparansi Block Hash & Bukti On-Chain
- Setiap pembelian dan resale tiket mencatat **Block Number**, **Block Hash**, dan **Transaction Hash** yang dapat disalin serta diverifikasi langsung di Sepolia Etherscan.
- Struk pembelian (*Purchase Receipt Modal*) langsung tampil setelah transaksi terkonfirmasi.
- Halaman **Tiket Saya (`/my-tickets`)** menampilkan tiket aktif, tab **Purchases** (riwayat pembelian lengkap dengan Block Hash), tab **Sold** (riwayat tiket yang terjual di resale), serta fitur unduh **E-Ticket PNG**.

### 4. Role-Based Access Control (Admin, Organizer, Buyer)
- **Admin (`/admin`)**: Membuat jadwal konser, menetapkan Organizer, dan mendaftarkan akun Organizer baru.
- **Organizer (`/organizer`)**: Mengatur zona dan harga tiket (tersedia preset 1-klik 4 Zona GBK), memantau penjualan on-chain, serta menjalankan **Gate Validator**.
- **Buyer**: Terhubung langsung menggunakan wallet MetaMask (tanpa registrasi akun Web2) untuk membeli tiket, menjual di Resale Market, dan menampilkan QR tiket.

### 5. On-Chain QR Gate Validator
- Pemindai QR berbasis kamera (`html5-qrcode`) untuk petugas gerbang di dashboard Organizer.
- Memverifikasi keaslian kepemilikan tiket, status check-in on-chain (`checkInTicket`), dan menampilkan log **Recent Scans** lengkap dengan **Block Hash**.

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| **Frontend** | Next.js 15 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v3 |
| **3D Engine** | Three.js, `@react-three/fiber`, `@react-three/drei` |
| **Blockchain** | Solidity `^0.8.20`, Hardhat, Ethers.js v6, Ethereum Sepolia Testnet |
| **Backend & Database** | Next.js Route Handlers, Supabase (PostgreSQL + Auth + RLS) |
| **QR & Scanner** | `qrcode.react`, `html5-qrcode` |

---

## Struktur Proyek

```text
ticketing/
├── blockchain/                 # Smart contract Hardhat (Solidity)
│   ├── contracts/
│   │   └── ConcertTicket.sol   # Kontrak utama (mint, resale, check-in, ECDSA voucher)
│   ├── scripts/
│   │   └── deploy.ts           # Script deploy + sinkronisasi ABI ke frontend
│   ├── test/
│   │   └── ConcertTicket.ts    # Unit test smart contract (11 test case)
│   └── .env.example
├── frontend/                   # Aplikasi web Next.js 15
│   ├── scripts/
│   │   └── create-admin.mjs    # Script CLI untuk membuat akun Admin pertama
│   ├── src/
│   │   ├── app/                # Halaman (Home, Event 3D, Resale, My Tickets, Admin, Organizer, Login, API)
│   │   ├── components/         # UI komponen, 3D Stadium, Modal Struk, QR Modal & Scanner
│   │   ├── context/            # AuthContext (Supabase) & Web3Context (MetaMask)
│   │   └── lib/                # ABI, helper contract, stadium layout, cache, Supabase client
│   └── .env.example
├── supabase/
│   └── schema.sql              # Skema tabel PostgreSQL, RLS policy, dan GRANT
├── DESIGN.md                   # Dokumen arsitektur & spesifikasi sistem
├── PLAN.md                     # Rencana implementasi hybrid Web2/Web3
└── UI.md                       # Panduan desain antarmuka monokrom gelap
```

---

## Panduan Instalasi & Menjalankan Lokal

### Prasyarat
- Node.js v20+ (disarankan v22)
- MetaMask terpasang di browser (jaringan **Sepolia Testnet** dengan saldo Sepolia ETH untuk gas fee)
- Akun & proyek [Supabase](https://supabase.com)

### 1. Setup Database Supabase
1. Buka **SQL Editor** di dashboard Supabase.
2. Salin dan jalankan seluruh isi file [`supabase/schema.sql`](supabase/schema.sql).

### 2. Setup & Deploy Smart Contract
```bash
cd blockchain
npm install
cp .env.example .env
```
Isi `blockchain/.env` dengan `SEPOLIA_RPC_URL` dan `PRIVATE_KEY` wallet deployer, lalu jalankan:
```bash
# Jalankan unit test
npm test

# Deploy ke Sepolia Testnet (otomatis menyalin ABI ke frontend/src/lib/abi.json)
npm run deploy:sepolia
```
Simpan alamat kontrak hasil deploy untuk dimasukkan ke konfigurasi frontend.

### 3. Setup Frontend
```bash
cd ../frontend
npm install
cp .env.example .env.local
```
Isi `frontend/.env.local` dengan:
- `NEXT_PUBLIC_CONTRACT_ADDRESS` (alamat kontrak dari langkah 2)
- `NEXT_PUBLIC_SEPOLIA_RPC_URL`
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `VOUCHER_SIGNER_PRIVATE_KEY` (private key wallet yang diset sebagai Voucher Signer pada kontrak)

### 4. Buat Akun Admin Pertama
```bash
node scripts/create-admin.mjs admin@contoh.com PasswordKuat123 "Super Admin"
```

### 5. Jalankan Aplikasi
```bash
npm run dev
```
Buka `http://localhost:3000` di browser.

---

## Catatan Keamanan
- Jangan pernah melakukan commit terhadap file `.env` atau `.env.local`.
- Pastikan `SUPABASE_SERVICE_ROLE_KEY` dan `VOUCHER_SIGNER_PRIVATE_KEY` hanya disimpan di sisi server (atau di menu Environment Variables saat deploy ke Vercel).
