"use client";

import Link from "next/link";
import { useState } from "react";
import { ConcertEvent, TicketTier } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { Calendar, MapPin, Ticket, ArrowDown, Box } from "lucide-react";

interface EventCardProps {
  event: ConcertEvent;
  tiers: TicketTier[];
  priority?: boolean;
}

export function EventCard({ event, tiers, priority = false }: EventCardProps) {
  const [expandedTierId, setExpandedTierId] = useState<number | null>(null);

  const totalMax = tiers.reduce((acc, t) => acc + t.maxSupply, 0);
  const totalSold = tiers.reduce((acc, t) => acc + t.sold, 0);
  const remaining = Math.max(0, totalMax - totalSold);
  const soldPct = totalMax > 0 ? Math.round((totalSold / totalMax) * 100) : 0;
  const isLowStock =
    event.isActive && totalMax > 0 && remaining > 0 && remaining / totalMax <= 0.2;

  return (
    <article className="bg-[#050505] border border-white/10 hover:border-white/20 rounded-2xl overflow-hidden flex flex-col transition-colors duration-200">
      {/* Cover Image 16/10 */}
      <Link
        href={`/events/${event.id}`}
        className="relative aspect-[16/10] bg-black overflow-hidden block group"
      >
        {event.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.imageUrl}
            alt={`Poster konser ${event.name}`}
            width={640}
            height={400}
            fetchPriority={priority ? "high" : undefined}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-neutral-400">
            <Ticket className="w-10 h-10" aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/20 to-transparent" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="bg-black/75 backdrop-blur-sm border border-white/15 text-[10px] font-semibold uppercase tracking-wider text-white px-2.5 py-1 rounded-full">
            {event.category || "CONCERT"}
          </span>

          {isLowStock && (
            <span className="bg-amber-500/15 backdrop-blur-sm border border-amber-500/40 text-[10px] font-semibold uppercase tracking-wider text-amber-400 px-2.5 py-1 rounded-full">
              Hampir Habis
            </span>
          )}
        </div>

        {!event.isActive && (
          <div className="absolute inset-0 bg-black/75 flex items-center justify-center">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-red-500/20 border border-red-500/40 text-red-400 uppercase tracking-wider">
              Penjualan Ditutup
            </span>
          </div>
        )}
      </Link>

      {/* Body */}
      <div className="p-5 flex-1 flex flex-col">
        <Link href={`/events/${event.id}`} className="group">
          <h3 className="text-xl font-bold text-white group-hover:text-neutral-200 transition-colors line-clamp-2">
            {event.name}
          </h3>
        </Link>

        <div className="mt-3 space-y-1.5 text-sm text-neutral-400">
          <p className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{event.venue}</span>
          </p>
          <p className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{event.date}</span>
          </p>
        </div>

        {/* Availability Progress Bar */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-neutral-400">Availability</span>
            <span className="font-medium text-white tabular-nums">
              {soldPct}% Sold
            </span>
          </div>
          <div className="h-1 w-full bg-neutral-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-300"
              style={{ width: `${soldPct}%` }}
            />
          </div>
          <p className="text-xs text-neutral-400 mt-1.5 tabular-nums">
            {totalMax > 0
              ? `${remaining} of ${totalMax} tickets left`
              : "Kategori tiket segera dibuka"}
          </p>
        </div>

        {/* Ticket Tiers Accordion with Smooth Grid Transition */}
        <div className="mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300 mb-3">
            TICKET TIERS
          </p>

          {tiers.length === 0 ? (
            <Link
              href={`/events/${event.id}`}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-white hover:bg-white/10 transition-colors"
            >
              <Box className="w-3.5 h-3.5" aria-hidden="true" />
              Lihat Denah 3D GBK
            </Link>
          ) : (
            <div className="space-y-2">
              {tiers.map((tier) => {
                const isOpen = expandedTierId === tier.id;
                const price = formatIdrWithEth(tier.priceIdr);
                const tierLeft = Math.max(0, tier.maxSupply - tier.sold);

                return (
                  <div
                    key={tier.id}
                    className="bg-[#0A0A0A] border border-white/5 hover:border-white/15 rounded-lg transition-colors overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTierId(isOpen ? null : tier.id)
                      }
                      aria-expanded={isOpen}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {tier.tierName}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-neutral-400">
                          {price.idr} ({price.ethEstimate})
                        </p>
                      </div>
                      <ArrowDown
                        className={`w-4 h-4 text-neutral-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-white" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    <div
                      className={`grid transition-[grid-template-rows] duration-200 ease-out ${
                        isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-white/10 space-y-3">
                          <div className="flex items-center justify-between text-xs text-neutral-400">
                            <span>
                              Zona {tier.zoneCode} (
                              {tier.isStanding ? "Standing" : "Seated 3D"})
                            </span>
                            <span className="font-mono tabular-nums text-white">
                              {tierLeft} tersisa
                            </span>
                          </div>
                          <Link
                            href={`/events/${event.id}`}
                            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-white text-black hover:bg-neutral-200 font-semibold text-xs py-2.5 rounded-lg transition-colors"
                          >
                            <Box className="w-3.5 h-3.5" aria-hidden="true" />
                            {tier.isStanding
                              ? "Pesan Area Standing"
                              : "Pilih Kursi di 3D GBK"}
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
