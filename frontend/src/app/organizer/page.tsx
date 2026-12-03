"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useWeb3 } from "@/context/Web3Context";
import { ZONE_MAX_CAPACITY } from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { ConcertEvent, StadiumZoneCode } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { shortenAddress } from "@/lib/format";
import { ZONE_META } from "@/lib/stadiumLayout";
import { QRScanner } from "@/components/QRScanner";
import {
  Layers,
  BarChart3,
  ScanLine,
  Power,
  ExternalLink,
  Trash2,
  Wallet,
  ShieldAlert,
  LayoutGrid,
} from "lucide-react";

type OrganizerTab = "scanner" | "tiers" | "sales";

export default function OrganizerPage() {
  const { profile, loading: authLoading, authFetch, refreshProfile } = useAuth();
  const { account, readContract, connectWallet, addToast } = useWeb3();

  const [activeTab, setActiveTab] = useState<OrganizerTab>("scanner");
  const [myEvents, setMyEvents] = useState<ConcertEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  const [tierEventId, setTierEventId] = useState<string>("");
  const [tierName, setTierName] = useState("VIP Floor");
  const [tierZone, setTierZone] = useState<StadiumZoneCode>("VIP");
  const [tierPriceIdr, setTierPriceIdr] = useState("2500000");
  const [tierSupply, setTierSupply] = useState("40");
  const [savingTier, setSavingTier] = useState(false);

  const loadAssignedEvents = useCallback(async () => {
    if (!profile) {
      setLoadingEvents(false);
      return;
    }
    setLoadingEvents(true);
    try {
      const url =
        profile.role === "admin"
          ? "/api/events"
          : `/api/events?organizerId=${profile.id}`;
      const res = await fetch(url);
      const data = await res.json();
      const rawEvents = Array.isArray(data.events) ? data.events : [];

      const enriched = await Promise.all(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rawEvents.map(async (row: any) => {
          const ev = mapSupabaseEvent(row, 0n);
          if (readContract) {
            try {
              const rawRev = await readContract.eventRevenueIdr(ev.id);
              ev.totalRevenueIdr = BigInt(rawRev);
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
          return ev;
        })
      );

      setMyEvents(enriched);
      if (enriched.length > 0 && !tierEventId) {
        setTierEventId(String(enriched[0].id));
      }
    } finally {
      setLoadingEvents(false);
    }
  }, [profile, readContract, tierEventId]);

  useEffect(() => {
    loadAssignedEvents();
  }, [loadAssignedEvents]);

  const handleZoneChange = (zone: StadiumZoneCode) => {
    setTierZone(zone);
    if (zone === "VIP") {
      setTierName("VIP Floor");
      setTierPriceIdr("2500000");
      setTierSupply("40");
    } else if (zone === "FESTIVAL") {
      setTierName("Festival Standing");
      setTierPriceIdr("1200000");
      setTierSupply("200");
    } else if (zone === "CAT1") {
      setTierName("CAT 1 Tribun Bawah");
      setTierPriceIdr("950000");
      setTierSupply("72");
    } else {
      setTierName("CAT 2 Tribun Atas");
      setTierPriceIdr("600000");
      setTierSupply("96");
    }
  };

  const handleSaveTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tierEventId) return;
    setSavingTier(true);
    try {
      const res = await authFetch(`/api/events/${tierEventId}/tiers`, {
        method: "POST",
        body: JSON.stringify({
          tierName,
          zoneCode: tierZone,
          priceIdr: Number(tierPriceIdr),
          maxSupply: Number(tierSupply),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan kategori.");

      addToast({
        type: "success",
        title: `Zona ${tierZone} Tersimpan`,
        description: "Langsung aktif di denah 3D Stadion GBK tanpa gas fee.",
      });
      await loadAssignedEvents();
    } catch (err) {
      addToast({
        type: "error",
        title: "Gagal Menyimpan Kategori",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setSavingTier(false);
    }
  };

  const handleSeedDefaultZones = async () => {
    if (!tierEventId) return;
    setSavingTier(true);
    try {
      const res = await authFetch(`/api/events/${tierEventId}/tiers`, {
        method: "POST",
        body: JSON.stringify({ preset: "GBK_DEFAULT" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengisi preset zona.");
      addToast({
        type: "success",
        title: "4 Zona Default GBK Aktif",
        description: "VIP, Festival Standing, CAT 1, dan CAT 2 berhasil dibuat.",
      });
      await loadAssignedEvents();
    } catch (err) {
      addToast({
        type: "error",
        title: "Gagal Mengisi Preset",
        description: err instanceof Error ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setSavingTier(false);
    }
  };

  const handleDeleteTier = async (eventId: number, tierId: number) => {
    const res = await authFetch(
      `/api/events/${eventId}/tiers?tierId=${tierId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      addToast({ type: "info", title: "Kategori Dihapus" });
      await loadAssignedEvents();
    }
  };

  const handleToggleEventActive = async (ev: ConcertEvent) => {
    const res = await authFetch(`/api/events/${ev.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: !ev.isActive }),
    });
    if (res.ok) {
      addToast({
        type: "success",
        title: !ev.isActive ? "Penjualan Dibuka" : "Penjualan Ditutup",
      });
      await loadAssignedEvents();
    }
  };

  const handleSyncWalletProfile = async () => {
    if (!account) {
      await connectWallet();
      return;
    }
    const res = await authFetch("/api/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ wallet_address: account }),
    });
    if (res.ok) {
      await refreshProfile();
      addToast({
        type: "success",
        title: "Wallet Check-In Diperbarui",
        description: `Wallet ${shortenAddress(account)} ditautkan ke profil panitia.`,
      });
      await loadAssignedEvents();
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-48 rounded-2xl bg-[#0A0A0A] border border-white/10" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 mx-auto text-neutral-400" aria-hidden="true" />
        <h1 className="text-xl font-bold text-white">
          Login Panitia Diperlukan
        </h1>
        <p className="text-xs text-neutral-400">
          Masuk dengan akun Panitia untuk menjalankan Ticket Validator, mengatur
          zona 3D GBK, dan memantau penjualan on-chain.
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

  const selectedEvent =
    myEvents.find((e) => String(e.id) === tierEventId) ?? myEvents[0] ?? null;

  const walletMatchesProfile = Boolean(
    account &&
      profile.wallet_address &&
      account.toLowerCase() === profile.wallet_address.toLowerCase()
  );

  return (
    <div className="max-w-6xl mx-auto px-4 pt-12 pb-24 space-y-8">
      {/* Header & Validator Role Indicator */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            ORGANIZER &amp; GATE VALIDATOR ({profile.full_name})
          </p>
          <h1 className="text-3xl font-bold text-white tracking-tight mt-1">
            Ticket Validator &amp; Tiers
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Pindai QR pass di pintu masuk, atur kategori zona 3D, dan pantau
            omzet on-chain.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 inline-flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                walletMatchesProfile || profile.role === "admin"
                  ? "bg-emerald-500"
                  : "bg-amber-500"
              }`}
            />
            <span className="text-white">
              {walletMatchesProfile || profile.role === "admin"
                ? "Validator Node Active"
                : "Connect Registered Wallet"}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSyncWalletProfile}
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-neutral-200 hover:bg-white/10"
          >
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            {account ? "Sync Wallet" : "Connect"}
          </button>
        </div>
      </div>

      {/* 3 Sub-Tabs */}
      <div
        role="tablist"
        className="bg-[#0A0A0A] border border-white/10 p-1 rounded-lg inline-flex flex-wrap gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "scanner"}
          onClick={() => setActiveTab("scanner")}
          className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-medium ${
            activeTab === "scanner"
              ? "bg-white text-black"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
          Gate Validator (QR)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tiers"}
          onClick={() => setActiveTab("tiers")}
          className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-medium ${
            activeTab === "tiers"
              ? "bg-white text-black"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          Ticket Tiers &amp; 3D Zones
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sales"}
          onClick={() => setActiveTab("sales")}
          className={`min-h-[38px] inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-medium ${
            activeTab === "sales"
              ? "bg-white text-black"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
          Sales &amp; Revenue ({myEvents.length})
        </button>
      </div>

      {/* Tab 1: Gate Scanner (Default for Validator) */}
      {activeTab === "scanner" && <QRScanner />}

      {/* Tab 2: Tiers & 3D Zones */}
      {activeTab === "tiers" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveTier}
            className="lg:col-span-5 bg-[#0A0A0A] rounded-2xl border border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                Configure 3D Zone
              </h2>
              {myEvents.length > 0 && (
                <button
                  type="button"
                  disabled={savingTier}
                  onClick={handleSeedDefaultZones}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-white text-xs font-medium hover:bg-white/10"
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  Fill 4 GBK Zones
                </button>
              )}
            </div>

            <div>
              <label
                htmlFor="org-event-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Assigned Event
              </label>
              <select
                id="org-event-select"
                value={tierEventId}
                onChange={(e) => setTierEventId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              >
                {myEvents.length === 0 ? (
                  <option value="">Belum ada konser ditugaskan Admin</option>
                ) : (
                  myEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      #{ev.id}: {ev.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                3D Stadium Zone (1 Zone = 1 Tier)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(["VIP", "FESTIVAL", "CAT1", "CAT2"] as StadiumZoneCode[]).map(
                  (z) => {
                    const meta = ZONE_META[z];
                    return (
                      <button
                        key={z}
                        type="button"
                        onClick={() => handleZoneChange(z)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          tierZone === z
                            ? "border-white bg-white/10"
                            : "border-white/10 bg-black hover:border-white/25"
                        }`}
                      >
                        <p className="text-xs font-semibold text-white">
                          {z}{" "}
                          <span className="font-normal text-neutral-400">
                            ({meta.isStanding ? "Standing" : "Seated"})
                          </span>
                        </p>
                        <p className="text-[10px] text-neutral-400 mt-0.5 tabular-nums">
                          Max {ZONE_MAX_CAPACITY[z]}
                        </p>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="org-tier-name"
                className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
              >
                Tier Name
              </label>
              <input
                id="org-tier-name"
                type="text"
                value={tierName}
                onChange={(e) => setTierName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 text-sm text-white"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="org-tier-price"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Price (IDR)
                </label>
                <input
                  id="org-tier-price"
                  type="number"
                  min={1000}
                  step={1000}
                  value={tierPriceIdr}
                  onChange={(e) => setTierPriceIdr(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-black border border-white/15 text-sm font-mono text-white"
                  required
                />
                {Number(tierPriceIdr) > 0 && (
                  <p className="text-[10px] font-mono text-neutral-400 mt-1 tabular-nums">
                    {formatIdrWithEth(Number(tierPriceIdr)).idr}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="org-tier-supply"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Supply (Max {ZONE_MAX_CAPACITY[tierZone]})
                </label>
                <input
                  id="org-tier-supply"
                  type="number"
                  min={1}
                  max={ZONE_MAX_CAPACITY[tierZone]}
                  value={tierSupply}
                  onChange={(e) => setTierSupply(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg bg-black border border-white/15 text-sm font-mono text-white"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingTier || myEvents.length === 0}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-45"
            >
              {savingTier ? "Saving..." : `Save Zone ${tierZone}`}
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#0A0A0A] rounded-2xl border border-white/10 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">
                  {selectedEvent
                    ? selectedEvent.name
                    : "Belum Ada Konser Ditugaskan"}
                </h2>
                <p className="text-xs text-neutral-400">
                  {selectedEvent
                    ? `${selectedEvent.date} • ${selectedEvent.venue}`
                    : "Minta Admin untuk membuat konser dan menugaskan akunmu."}
                </p>
              </div>
              {selectedEvent && (
                <Link
                  href={`/events/${selectedEvent.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10"
                >
                  Preview 3D GBK
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>

            {selectedEvent && (selectedEvent.tiers || []).length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(selectedEvent.tiers || []).map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl bg-black border border-white/10 p-4 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-neutral-200">
                          {t.zoneCode} ({t.isStanding ? "Standing" : "Seated"})
                        </span>
                        <h3 className="text-sm font-bold text-white mt-1.5">
                          {t.tierName}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTier(selectedEvent.id, t.id)}
                        className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400"
                        aria-label={`Hapus kategori ${t.tierName}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex items-end justify-between pt-2 border-t border-white/10">
                      <div>
                        <p className="text-sm font-mono font-semibold text-white tabular-nums">
                          {formatIdrWithEth(t.priceIdr).idr}
                        </p>
                        <p className="text-[10px] font-mono text-neutral-400 tabular-nums">
                          {formatIdrWithEth(t.priceIdr).ethEstimate}
                        </p>
                      </div>
                      <p className="text-xs text-neutral-400 tabular-nums">
                        Sold: <strong className="text-white">{t.sold}</strong> /{" "}
                        {t.maxSupply}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-400 py-8 text-center">
                Belum ada kategori tiket. Klik tombol{" "}
                <strong className="text-white">Fill 4 GBK Zones</strong> untuk
                membuat VIP, Festival, CAT 1, dan CAT 2 sekaligus.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Sales & On-Chain Revenue */}
      {activeTab === "sales" && (
        <div className="space-y-4">
          {loadingEvents ? (
            <div className="h-40 rounded-2xl bg-[#0A0A0A] border border-white/10" />
          ) : myEvents.length === 0 ? (
            <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] p-10 text-center text-xs text-neutral-400">
              Belum ada konser yang ditugaskan kepada akun panitia ini.
            </div>
          ) : (
            myEvents.map((ev) => {
              const tiers = ev.tiers || [];
              const rev = formatIdrWithEth(ev.totalRevenueIdr);
              const totalSold = tiers.reduce((a, t) => a + t.sold, 0);
              const totalMax = tiers.reduce((a, t) => a + t.maxSupply, 0);

              return (
                <article
                  key={ev.id}
                  className="bg-[#0A0A0A] rounded-2xl border border-white/10 p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-black border border-white/10 text-neutral-300">
                          Event #{ev.id}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ev.isActive ? "bg-emerald-500" : "bg-red-500"
                            }`}
                          />
                          {ev.isActive ? "Open" : "Closed"}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-white mt-1.5">
                        {ev.name}
                      </h3>
                      <p className="text-xs text-neutral-400">
                        {ev.date} • {ev.venue}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleEventActive(ev)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10"
                    >
                      <Power className="w-3.5 h-3.5" aria-hidden="true" />
                      {ev.isActive ? "Close Sales" : "Open Sales"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl bg-black border border-white/10 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                        TICKETS SOLD
                      </p>
                      <p className="text-2xl font-mono font-bold text-white mt-1.5 tabular-nums">
                        {totalSold} / {totalMax}
                      </p>
                    </div>
                    <div className="rounded-xl bg-black border border-white/10 p-4 sm:col-span-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                        ON-CHAIN REVENUE (IDR)
                      </p>
                      <p className="text-2xl font-mono font-bold text-white mt-1.5 tabular-nums">
                        {rev.idr}{" "}
                        <span className="text-xs font-normal text-neutral-400">
                          ({rev.ethEstimate})
                        </span>
                      </p>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
