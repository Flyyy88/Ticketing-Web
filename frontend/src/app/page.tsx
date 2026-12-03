"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useWeb3 } from "@/context/Web3Context";
import { EVENT_CATEGORIES } from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { ConcertEvent } from "@/lib/types";
import { EventCard } from "@/components/EventCard";
import {
  Search,
  RefreshCw,
  AlertCircle,
  LogIn,
  Calendar,
  Ticket,
} from "lucide-react";

export default function HomePage() {
  const { readContract } = useWeb3();
  const [events, setEvents] = useState<ConcertEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("Semua");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/events");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat konser dari Supabase.");
      }

      const rawList = Array.isArray(data.events) ? data.events : [];
      // Tampilkan data konser dari Supabase seketika tanpa menunggu RPC Sepolia
      const initialMapped: ConcertEvent[] = rawList.map((row: unknown) =>
        mapSupabaseEvent(row, 0n)
      );
      setEvents(initialMapped);
      setLoading(false);

      // Sinkronkan jumlah tiket terjual on-chain di background agar pindah tab cepat
      if (readContract && initialMapped.length > 0) {
        Promise.all(
          initialMapped.map(async (ev) => {
            if (!ev.tiers || ev.tiers.length === 0) return ev;
            try {
              const counts = await readContract.getTierSoldCounts(
                ev.id,
                ev.tiers.map((t) => t.id)
              );
              return {
                ...ev,
                tiers: ev.tiers.map((t, idx) => ({
                  ...t,
                  sold: Number(counts[idx] ?? 0),
                })),
              };
            } catch {
              return ev;
            }
          })
        ).then((enriched) => setEvents(enriched));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat katalog konser."
      );
      setLoading(false);
    }
  }, [readContract]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const filtered = events.filter((event) => {
    const matchCat =
      selectedCategory === "Semua" ||
      event.category.toLowerCase() === selectedCategory.toLowerCase();
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      event.name.toLowerCase().includes(q) ||
      event.venue.toLowerCase().includes(q) ||
      event.description.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  // Real platform metrics computed directly from Supabase + Sepolia
  const activeEventsCount = events.filter((e) => e.isActive).length;
  const totalTicketsAvailable = events.reduce((sum, ev) => {
    if (!ev.isActive) return sum;
    const tiers = ev.tiers || [];
    return (
      sum +
      tiers.reduce((acc, t) => acc + Math.max(0, t.maxSupply - t.sold), 0)
    );
  }, 0);

  return (
    <div className="bg-black text-white">
      {/* Centered Hero Section (Eyebrow pill dropped per user decision) */}
      <section className="pt-20 pb-14 px-4 text-center animate-stage-reveal">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white">
            Web3 Ticketing Platform
          </h1>
          <p className="max-w-xl mx-auto text-neutral-400 text-base mt-4 leading-relaxed">
            Marketplace tiket konser anti-calo berbasis Ethereum Sepolia dengan
            pemilihan kursi 3D Stadion GBK, batas maksimal 2 tiket per wallet,
            dan verifikasi QR on-chain.
          </p>
        </div>
      </section>

      {/* Platform Metrics Grid (3 Columns, 100% Real Data) */}
      <section
        aria-label="Ringkasan platform"
        className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl mx-auto px-4"
      >
        <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-6 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              ACTIVE EVENTS
            </p>
            <p className="text-3xl font-bold text-white mt-2 tabular-nums">
              {loading ? "..." : activeEventsCount}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
            <Calendar className="w-5 h-5 text-neutral-400" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-6 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              TICKETS AVAILABLE
            </p>
            <p className="text-3xl font-bold text-white mt-2 tabular-nums">
              {loading ? "..." : totalTicketsAvailable.toLocaleString("id-ID")}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
            <Ticket className="w-5 h-5 text-neutral-400" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-6 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              PLATFORM STATUS
            </p>
            <p className="text-3xl font-bold text-white mt-2">
              {error ? "Offline" : "Online"}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                error ? "bg-red-500" : "bg-emerald-500"
              }`}
            />
          </div>
        </div>
      </section>

      {/* Search & Category Controls */}
      <section className="max-w-6xl mx-auto px-4 mt-14">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pb-6 border-b border-white/10">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="concert-search" className="sr-only">
              Cari konser atau stadion
            </label>
            <Search
              className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="concert-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama konser atau stadion..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#0A0A0A] border border-white/10 focus:border-white/30 text-sm text-white placeholder:text-neutral-400"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto">
            <div className="bg-[#0A0A0A] border border-white/10 p-1 rounded-lg inline-flex gap-1">
              {["Semua", ...EVENT_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? "bg-white text-black"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadEvents}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10 shrink-0"
              aria-label="Muat ulang daftar konser"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Event Listing Grid (3 Columns) */}
      <section className="max-w-6xl mx-auto px-4 mt-8 pb-24">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden"
              >
                <div className="aspect-[16/10] shimmer-dark" />
                <div className="p-5 space-y-3">
                  <div className="h-5 shimmer-dark rounded w-3/4" />
                  <div className="h-3 shimmer-dark rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="border border-dashed border-red-500/30 rounded-2xl bg-[#050505] py-12 px-6 text-center max-w-lg mx-auto space-y-3">
            <AlertCircle
              className="w-8 h-8 mx-auto text-red-400"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-white">
              Gagal Terhubung ke Database
            </h2>
            <p className="text-xs text-neutral-400">{error}</p>
            <button
              type="button"
              onClick={loadEvents}
              className="min-h-[42px] px-4 py-2 rounded-lg bg-white text-black text-xs font-medium hover:bg-neutral-200"
            >
              Coba Lagi
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-3">
            <Ticket
              className="w-8 h-8 mx-auto text-neutral-400"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-white">
              Belum Ada Konser Tersedia
            </h2>
            <p className="text-xs text-neutral-400">
              Login sebagai Admin untuk mempublikasikan konser pertama dan
              menugaskan Panitia.
            </p>
            <Link
              href="/login"
              className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-black text-xs font-medium hover:bg-neutral-200"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              Login Admin / Panitia
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filtered.map((event, idx) => (
              <EventCard
                key={event.id}
                event={event}
                tiers={event.tiers || []}
                priority={idx === 0}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
