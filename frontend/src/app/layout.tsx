import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { Web3Provider } from "@/context/Web3Context";
import { Navbar } from "@/components/Navbar";
import { ToastContainer } from "@/components/Toast";

export const metadata: Metadata = {
  title: "TICKETING: Web3 Ticketing Platform & 3D Stadion GBK",
  description:
    "Platform ticketing konser Web3 anti-calo di Ethereum Sepolia Testnet dengan pemilihan kursi 3D Stadion GBK dan verifikasi QR on-chain.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="font-sans min-h-screen flex flex-col bg-black text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-white focus:text-black focus:font-semibold"
        >
          Langsung ke konten utama
        </a>
        <AuthProvider>
          <Web3Provider>
            <Navbar />
            <main id="main-content" className="flex-1">
              {children}
            </main>
            <footer className="border-t border-white/10 bg-black mt-20">
              <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-neutral-400">
                <p>
                  <span className="font-bold tracking-tight text-white uppercase">
                    TICKETING
                  </span>{" "}
                  • Platform Ticketing Konser Anti-Calo (Supabase + Ethereum
                  Sepolia)
                </p>
                <p className="font-mono tabular-nums text-neutral-400">
                  Mode Testnet: 0 ETH (Hanya Gas Fee Sepolia)
                </p>
              </div>
            </footer>
            <ToastContainer />
          </Web3Provider>
        </AuthProvider>
      </body>
    </html>
  );
}
