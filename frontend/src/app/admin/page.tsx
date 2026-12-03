"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useWeb3 } from "@/context/Web3Context";
import { EVENT_CATEGORIES, PRESET_POSTERS } from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { ConcertEvent, UserProfile } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { shortenAddress } from "@/lib/format";
import {
  PlusCircle,
  Users,
  Power,
  Trash2,
  ExternalLink,
  ShieldAlert,
  Wallet,
  Calendar,
} from "lucide-react";

type AdminTab = "events" | "organizers";

export default function AdminPage() {
  const { profile, loading: authLoading, authFetch } = useAuth();
  const { account, readContract, addToast } = useWeb3();

  const [tab, setTab] = useState<AdminTab>("events");
  const [events, setEvents] = useState<ConcertEvent[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  const [evName, setEvName] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evCategory, setEvCategory] = useState<string>("Musik");
  const [evVenue, setEvVenue] = useState("Stadion Utama Gelora Bung Karno (GBK)");
  const [evDate, setEvDate] = useState("20 Desember 2026, 19:00 WIB");
  const [evImage, setEvImage] = useState(PRESET_POSTERS[0].url);
  const [selectedOrgId, setSelectedOrgId] = useState("");
  const [orgWallet, setOrgWallet] = useState("");
  const [creating, setCreating] = useState(false);

  const [newOrgName, setNewOrgName] = useState("");
  const [newOrgEmail, setNewOrgEmail] = useState("");
  const [newOrgPassword, setNewOrgPassword] = useState("");
  const [newOrgWallet, setNewOrgWallet] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  const loadData = useCallback(async () => {
    if (!profile || profile.role !== "admin") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [evRes, orgRes] = await Promise.all([
        fetch("/api/events"),
        authFetch("/api/admin/organizers"),
      ]);
      const evJson = await evRes.json();
      const orgJson = await orgRes.json();

      const rawEvents = Array.isArray(evJson.events) ? evJson.events : [];
      const mapped = await Promise.all(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rawEvents.map(async (row: any) => {
          let rev = 0n;
          const ev = mapSupabaseEvent(row, 0n);
          if (readContract) {
            try {
              const rawRev = await readContract.eventRevenueIdr(ev.id);
              rev = BigInt(rawRev);
              if (ev.tiers && ev.tiers.length > 0) {
                const counts = await readContract.getTierSoldCounts(
                  ev.id,
                  ev.tiers.map((t) => t.id)
                );
                ev.tiers = ev.tiers.map((t, idx) => ({
                  ...t,
                  sold: Number(counts[idx] ?? 0),
                }));
              }
            } catch {
              // Ignore RPC read error
            }
          }
          return { ...ev, totalRevenueIdr: rev };
        })
      );

      setEvents(mapped);
      setUsers(Array.isArray(orgJson.users) ? orgJson.users : []);
    } finally {
      setLoading(false);
    }
  }, [authFetch, profile, readContract]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const organizers = users.filter((u) => u.role === "organizer");

  const handleSelectOrganizer = (id: string) => {
    setSelectedOrgId(id);
    const found = users.find((u) => u.id === id);
    if (found?.wallet_address) {
      setOrgWallet(found.wallet_address);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await authFetch("/api/events", {
        method: "POST",
        body: JSON.stringify({
          name: evName,
          description: evDesc,
          category: evCategory,
          venue: evVenue,
          date: evDate,
          imageUrl: evImage,
          organizerId: selectedOrgId || null,
          organizerWallet: orgWallet,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat konser.");

      addToast({
        type: "success",
        title: "Konser Berhasil Dibuat",
        description:
          "Panitia yang ditugaskan kini bisa langsung mengatur kategori & zona 3D GBK.",
      });
      setEvName("");
      setEvDesc("");
      await loadData();
    } catch (err) {
      addToast({
        type: "error",
        title: "Gagal Membuat Konser",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEvent = async (ev: ConcertEvent) => {
    const res = await authFetch(`/api/events/${ev.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !ev.isActive }),
    });
    if (res.ok) {
      addToast({
        type: "success",
        title: !ev.isActive ? "Penjualan Dibuka" : "Penjualan Ditutup",
      });
      await loadData();
    }
  };

  const handleDeleteEvent = async (ev: ConcertEvent) => {
    if (!confirm(`Hapus konser "${ev.name}" dari katalog?`)) return;
    const res = await authFetch(`/api/events/${ev.id}`, { method: "DELETE" });
    if (res.ok) {
      addToast({ type: "info", title: "Konser Dihapus" });
      await loadData();
    }
  };

  const handleToggleUser = async (u: UserProfile) => {
    const res = await authFetch("/api/admin/organizers", {
      method: "PATCH",
      body: JSON.stringify({ id: u.id, is_active: !u.is_active }),
    });
    if (res.ok) {
      addToast({
        type: "success",
        title: `Akun ${u.full_name} ${!u.is_active ? "Diaktifkan" : "Dinonaktifkan"}`,
      });
      await loadData();
    }
  };

  const handleCreateOrganizer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingOrg(true);
    try {
      const res = await authFetch("/api/admin/organizers", {
        method: "POST",
        body: JSON.stringify({
          fullName: newOrgName.trim(),
          email: newOrgEmail.trim(),
          password: newOrgPassword,
          walletAddress: newOrgWallet.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mendaftarkan panitia.");

      addToast({
        type: "success",
        title: "Akun Panitia Berhasil Dibuat",
        description: `${newOrgEmail.trim()} kini dapat login di /login.`,
      });
      setNewOrgName("");
      setNewOrgEmail("");
      setNewOrgPassword("");
      setNewOrgWallet("");
      await loadData();
    } catch (err) {
      addToast({
        type: "error",
        title: "Gagal Mendaftarkan Panitia",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setCreatingOrg(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-48 rounded-2xl bg-[#0A0A0A] border border-white/10" />
      </div>
    );
  }

  if (!profile || profile.role !== "admin") {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 mx-auto text-red-400" aria-hidden="true" />
        <h1 className="text-xl font-bold text-white">Akses Khusus Admin</h1>
        <p className="text-xs text-neutral-400">
          Login menggunakan akun Admin untuk membuat konser dan mendaftarkan
          akun panitia.
        </p>
        <Link
          href="/login"
          className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-lg bg-white text-black text-sm font-semibold"
        >
          Ke Halaman Login
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 pt-12 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            ADMINISTRATOR CONSOLE
          </p>
          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Events &amp; Organizers
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Buat konser, tugaskan panitia, dan kelola akses akun di Supabase
            (tanpa gas fee).
          </p>
        </div>

        <div
          role="tablist"
          className="bg-[#0A0A0A] border border-white/10 p-1 rounded-lg inline-flex gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "events"}
            onClick={() => setTab("events")}
            className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-medium ${
              tab === "events"
                ? "bg-white text-black"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
            Events ({events.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "organizers"}
            onClick={() => setTab("organizers")}
            className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-medium ${
              tab === "organizers"
                ? "bg-white text-black"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            Organizers ({organizers.length})
          </button>
        </div>
      </div>

      {tab === "events" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateEvent}
            className="lg:col-span-5 bg-[#0A0A0A] rounded-2xl border border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-white" aria-hidden="true" />
              <h2 className="text-sm font-bold text-white">Create Event</h2>
            </div>

            <div>
              <label
                htmlFor="admin-ev-name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Nama Konser
              </label>
              <input
                id="admin-ev-name"
                type="text"
                value={evName}
                onChange={(e) => setEvName(e.target.value)}
                placeholder="Nama konser"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="admin-ev-desc"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Deskripsi
              </label>
              <textarea
                id="admin-ev-desc"
                rows={2}
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                placeholder="Lineup artis & detail acara..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-ev-cat"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Kategori
                </label>
                <select
                  id="admin-ev-cat"
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                >
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="admin-ev-date"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Tanggal &amp; Jam
                </label>
                <input
                  id="admin-ev-date"
                  type="text"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-ev-venue"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Lokasi / Stadion
              </label>
              <input
                id="admin-ev-venue"
                type="text"
                value={evVenue}
                onChange={(e) => setEvVenue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="admin-ev-org"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Tugaskan ke Panitia
              </label>
              <select
                id="admin-ev-org"
                value={selectedOrgId}
                onChange={(e) => handleSelectOrganizer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
              >
                <option value="">Pilih Panitia Terdaftar</option>
                {organizers.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.full_name} ({org.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="admin-ev-wallet"
                  className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400"
                >
                  Wallet Panitia (Gate Check-In)
                </label>
                {account && (
                  <button
                    type="button"
                    onClick={() => setOrgWallet(account)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-white hover:underline"
                  >
                    <Wallet className="w-3 h-3" aria-hidden="true" />
                    Use My Wallet
                  </button>
                )}
              </div>
              <input
                id="admin-ev-wallet"
                type="text"
                value={orgWallet}
                onChange={(e) => setOrgWallet(e.target.value)}
                placeholder="0x..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-xs font-mono text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="admin-ev-img"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Poster URL
              </label>
              <input
                id="admin-ev-img"
                type="url"
                value={evImage}
                onChange={(e) => setEvImage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-black border border-white/15 text-xs font-mono text-white"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {PRESET_POSTERS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setEvImage(p.url)}
                    className={`px-2.5 py-1 rounded text-[10px] font-medium border ${
                      evImage === p.url
                        ? "bg-white text-black border-white"
                        : "bg-black border-white/10 text-neutral-400 hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-45"
            >
              {creating ? "Saving..." : "Publish Event"}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {loading ? (
              <div className="h-40 rounded-2xl bg-[#0A0A0A] border border-white/10" />
            ) : events.length === 0 ? (
              <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] p-10 text-center text-xs text-neutral-400">
                Belum ada konser dibuat. Buat konser pertamamu di form sebelah
                kiri.
              </div>
            ) : (
              events.map((ev) => {
                const tiers = ev.tiers || [];
                const totalSold = tiers.reduce((a, t) => a + t.sold, 0);
                const totalMax = tiers.reduce((a, t) => a + t.maxSupply, 0);
                const rev = formatIdrWithEth(ev.totalRevenueIdr);

                return (
                  <article
                    key={ev.id}
                    className="bg-[#0A0A0A] rounded-2xl border border-white/10 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-black border border-white/10 text-neutral-300">
                            #{ev.id}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                ev.isActive ? "bg-emerald-500" : "bg-red-500"
                              }`}
                            />
                            {ev.isActive ? "Active" : "Closed"}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-white mt-1.5">
                          {ev.name}
                        </h3>
                        <p className="text-xs text-neutral-400">
                          {ev.date} • {ev.venue}
                        </p>
                        <p className="text-xs text-neutral-400 mt-1">
                          Panitia:{" "}
                          <span className="text-white font-medium">
                            {ev.organizerName || "Belum ditugaskan"}
                          </span>{" "}
                          <span className="font-mono">
                            ({shortenAddress(ev.organizerWallet)})
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/events/${ev.id}`}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-white/5 border border-white/10 text-white hover:bg-white/10"
                          aria-label={`Lihat denah 3D ${ev.name}`}
                        >
                          <ExternalLink className="w-4 h-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleToggleEvent(ev)}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-white/5 border border-white/10 text-amber-400 hover:bg-white/10"
                          aria-label={
                            ev.isActive ? "Tutup penjualan" : "Buka penjualan"
                          }
                        >
                          <Power className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev)}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20"
                          aria-label={`Hapus konser ${ev.name}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 text-xs">
                      <div>
                        <p className="text-neutral-400">Sold (On-Chain)</p>
                        <p className="font-mono font-semibold text-white tabular-nums">
                          {totalSold} / {totalMax} ({tiers.length} zones)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-neutral-400">On-Chain Revenue</p>
                        <p className="font-mono font-semibold text-white tabular-nums">
                          {rev.idr}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === "organizers" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleCreateOrganizer}
            className="lg:col-span-4 bg-[#0A0A0A] rounded-2xl border border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-white" aria-hidden="true" />
              <h2 className="text-sm font-bold text-white">
                Register Organizer
              </h2>
            </div>

            <div>
              <label
                htmlFor="new-org-name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Nama Lengkap / EO
              </label>
              <input
                id="new-org-name"
                type="text"
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder="Nama panitia"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="new-org-email"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Email Panitia
              </label>
              <input
                id="new-org-email"
                type="email"
                value={newOrgEmail}
                onChange={(e) => setNewOrgEmail(e.target.value)}
                placeholder="panitia@domain.com"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div>
              <label
                htmlFor="new-org-pass"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Password (min. 6 karakter)
              </label>
              <input
                id="new-org-pass"
                type="password"
                minLength={6}
                value={newOrgPassword}
                onChange={(e) => setNewOrgPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="new-org-wallet"
                  className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400"
                >
                  Wallet Sepolia
                </label>
                {account && (
                  <button
                    type="button"
                    onClick={() => setNewOrgWallet(account)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-white hover:underline"
                  >
                    <Wallet className="w-3 h-3" aria-hidden="true" />
                    Use MetaMask
                  </button>
                )}
              </div>
              <input
                id="new-org-wallet"
                type="text"
                value={newOrgWallet}
                onChange={(e) => setNewOrgWallet(e.target.value)}
                placeholder="0x..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-xs font-mono text-white"
                required
              />
            </div>

            <button
              type="submit"
              disabled={creatingOrg}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-45"
            >
              {creatingOrg ? "Creating..." : "Create Organizer Account"}
            </button>
          </form>

          <div className="lg:col-span-8 bg-[#0A0A0A] rounded-2xl border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-400">
                  <tr>
                    <th className="px-5 py-3.5">NAME</th>
                    <th className="px-5 py-3.5">EMAIL</th>
                    <th className="px-5 py-3.5">ROLE</th>
                    <th className="px-5 py-3.5">WALLET</th>
                    <th className="px-5 py-3.5">STATUS</th>
                    <th className="px-5 py-3.5 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-xs">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3.5 font-semibold text-white">
                        {u.full_name}
                      </td>
                      <td className="px-5 py-3.5 text-neutral-400">{u.email}</td>
                      <td className="px-5 py-3.5">
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-neutral-300">
                        {u.wallet_address ? shortenAddress(u.wallet_address, 6) : "-"}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${
                            u.is_active
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : "bg-red-500/10 text-red-400 border-red-500/30"
                          }`}
                        >
                          {u.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {u.id !== profile.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleUser(u)}
                            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10"
                          >
                            {u.is_active ? "Disable" : "Enable"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
