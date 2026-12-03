"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { LogIn, ShieldCheck, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const { profile, login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile) {
      router.replace(profile.role === "admin" ? "/admin" : "/organizer");
    }
  }, [profile, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const prof = await login(email.trim(), password);
      router.push(prof.role === "admin" ? "/admin" : "/organizer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Email atau password salah.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-[#0A0A0A] rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
        <div className="border-b border-white/10 p-6 text-center">
          <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 text-white mx-auto flex items-center justify-center mb-3">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Admin &amp; Panitia Login
          </h1>
          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
            Akses khusus pengelola konser dan validator pintu masuk. Penonton
            cukup klik Connect Wallet tanpa akun.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 flex items-start gap-2 text-xs text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@domain.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-sm text-white placeholder:text-neutral-500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-sm text-white placeholder:text-neutral-500"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-45 transition-colors"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-[11px] text-neutral-400 text-center pt-3 border-t border-white/10">
            Pendaftaran akun Panitia hanya dapat dilakukan oleh Admin melalui
            Panel Admin.
          </p>
        </div>
      </div>
    </div>
  );
}
