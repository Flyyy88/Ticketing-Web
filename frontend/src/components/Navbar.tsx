"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useWeb3 } from "@/context/Web3Context";
import { useAuth } from "@/context/AuthContext";
import { shortenAddress } from "@/lib/format";
import {
  Wallet,
  AlertTriangle,
  Menu,
  X,
  LogOut,
  ChevronDown,
  LogIn,
  UserCog,
} from "lucide-react";

const PUBLIC_NAV_LINKS = [
  { href: "/", label: "Events" },
  { href: "/resale", label: "Resale" },
  { href: "/my-tickets", label: "My Tickets" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    account,
    ethBalance,
    isSepolia,
    isConnecting,
    connectWallet,
    disconnectWallet,
    switchToSepolia,
  } = useWeb3();
  const { profile, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setWalletMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLogoutStaff = async () => {
    await logout();
    setMobileOpen(false);
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-50 bg-black/90 backdrop-blur-md border-b border-white/10 h-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
        {/* Left: Brand Wordmark */}
        <Link
          href="/"
          className="text-lg font-bold tracking-tight text-white uppercase shrink-0"
        >
          TICKETING
        </Link>

        {/* Center: Minimal Horizontal Nav */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-6"
        >
          {PUBLIC_NAV_LINKS.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/" || pathname.startsWith("/events")
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`text-sm transition-colors duration-200 ${
                  active
                    ? "text-white font-medium"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}

          {profile?.role === "admin" && (
            <Link
              href="/admin"
              aria-current={pathname.startsWith("/admin") ? "page" : undefined}
              className={`text-sm transition-colors duration-200 ${
                pathname.startsWith("/admin")
                  ? "text-white font-medium"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Admin
            </Link>
          )}

          {profile && (
            <Link
              href="/organizer"
              aria-current={pathname.startsWith("/organizer") ? "page" : undefined}
              className={`text-sm transition-colors duration-200 ${
                pathname.startsWith("/organizer")
                  ? "text-white font-medium"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Validator &amp; Panitia
            </Link>
          )}
        </nav>

        {/* Right: Staff Auth + RainbowKit-style Wallet Pill */}
        <div className="hidden md:flex items-center gap-2.5">
          {profile ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-neutral-200">
                <UserCog className="w-3.5 h-3.5 text-neutral-400" aria-hidden="true" />
                <span className="max-w-[88px] truncate">{profile.full_name}</span>
              </span>
              <button
                type="button"
                onClick={handleLogoutStaff}
                className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Logout akun staff"
                title="Logout akun staff"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Admin / Panitia
            </Link>
          )}

          {account && !isSepolia && (
            <button
              type="button"
              onClick={switchToSepolia}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Switch Sepolia
            </button>
          )}

          {account ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setWalletMenuOpen((v) => !v)}
                aria-expanded={walletMenuOpen}
                className="bg-[#141414] border border-white/10 hover:border-white/20 rounded-full p-1 pl-3.5 flex items-center gap-2.5 transition-colors"
              >
                <span className="text-xs font-mono tabular-nums text-neutral-200">
                  {ethBalance ? `${ethBalance} ETH` : "Sepolia"}
                </span>
                <span className="inline-flex items-center gap-1.5 bg-white/10 rounded-full px-2.5 py-1 text-xs font-mono text-white">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isSepolia ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  />
                  {shortenAddress(account)}
                  <ChevronDown className="w-3 h-3 text-neutral-400" aria-hidden="true" />
                </span>
              </button>

              {walletMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-[#0A0A0A] border border-white/15 shadow-2xl p-2 space-y-1">
                  <div className="px-3 py-2 border-b border-white/10">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                      Connected Wallet
                    </p>
                    <p className="text-xs font-mono text-white mt-0.5">
                      {shortenAddress(account, 6)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWalletMenuOpen(false);
                      disconnectWallet();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-white/5 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Disconnect Wallet
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={connectWallet}
              disabled={isConnecting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-white text-black hover:bg-neutral-200 disabled:opacity-50 transition-colors"
            >
              <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
              {isConnecting ? "Connecting..." : "Connect Wallet"}
            </button>
          )}
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-white hover:bg-white/10"
          aria-label={mobileOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? (
            <X className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Menu className="w-5 h-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-b border-white/10 bg-black px-4 py-4 space-y-2">
          {PUBLIC_NAV_LINKS.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/" || pathname.startsWith("/events")
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3.5 py-3 rounded-lg text-sm font-medium ${
                  active
                    ? "bg-white/10 text-white"
                    : "text-neutral-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {profile?.role === "admin" && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="block px-3.5 py-3 rounded-lg text-sm font-medium text-white bg-white/5"
            >
              Admin
            </Link>
          )}
          {profile && (
            <Link
              href="/organizer"
              onClick={() => setMobileOpen(false)}
              className="block px-3.5 py-3 rounded-lg text-sm font-medium text-white bg-white/5"
            >
              Validator &amp; Panitia
            </Link>
          )}

          <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
            {profile ? (
              <div className="flex items-center justify-between bg-[#0A0A0A] p-3 rounded-xl border border-white/10 text-xs">
                <div>
                  <p className="font-medium text-white">{profile.full_name}</p>
                  <p className="text-neutral-400 uppercase">{profile.role}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogoutStaff}
                  className="text-red-400 font-medium px-3 py-2"
                >
                  Logout
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white/5 border border-white/10 text-white"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Login Admin / Panitia
              </Link>
            )}

            {account ? (
              <div className="flex items-center justify-between bg-[#0A0A0A] p-3 rounded-xl border border-white/10 text-xs">
                <div>
                  <p className="font-mono text-white">
                    {shortenAddress(account, 6)}
                  </p>
                  {ethBalance && (
                    <p className="font-mono text-neutral-400 tabular-nums">
                      {ethBalance} ETH
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={disconnectWallet}
                  className="text-red-400 font-medium px-2 py-1"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={connectWallet}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium bg-white text-black"
              >
                <Wallet className="w-4 h-4" aria-hidden="true" />
                Connect Wallet
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
