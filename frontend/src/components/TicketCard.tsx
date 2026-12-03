"use client";

import { useState } from "react";
import { TicketWithEvent } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { etherscanBlockUrl, shortenAddress } from "@/lib/format";
import {
  QrCode,
  Tag,
  XCircle,
  Calendar,
  MapPin,
  Ticket,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";

interface TicketCardProps {
  info: TicketWithEvent;
  onShowQR: (info: TicketWithEvent) => void;
  onOpenResale: (info: TicketWithEvent) => void;
  onCancelResale: (ticketId: number) => void;
  busyTicketId: number | null;
}

export function TicketCard({
  info,
  onShowQR,
  onOpenResale,
  onCancelResale,
  busyTicketId,
}: TicketCardProps) {
  const { ticket, event, blockHash, blockNumber } = info;
  const [copiedId, setCopiedId] = useState(false);
  const [copiedBlock, setCopiedBlock] = useState(false);
  const isBusy = busyTicketId === ticket.id;
  const origPrice = formatIdrWithEth(ticket.originalPriceIdr);

  const handleCopyTokenId = async () => {
    try {
      await navigator.clipboard.writeText(String(ticket.id));
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyBlockHash = async () => {
    if (!blockHash) return;
    try {
      await navigator.clipboard.writeText(blockHash);
      setCopiedBlock(true);
      setTimeout(() => setCopiedBlock(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <article className="bg-[#0A0A0A] border border-white/10 hover:border-white/20 transition-colors rounded-2xl overflow-hidden flex flex-col">
      {/* Compact Top Banner */}
      <div className="relative h-32 bg-black overflow-hidden">
        {event?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.imageUrl}
            alt={`Banner ${event.name}`}
            width={400}
            height={128}
            className={`w-full h-full object-cover ${
              ticket.isUsed ? "grayscale opacity-40" : ""
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-neutral-600">
            <Ticket className="w-8 h-8" aria-hidden="true" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/30 to-transparent" />

        <span className="absolute top-3 left-3 bg-black/80 border border-white/15 text-[10px] font-mono uppercase px-2.5 py-1 rounded-full text-white">
          {ticket.zoneCode}
        </span>

        <span className="absolute top-3 right-3 bg-black/80 border border-white/15 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full inline-flex items-center gap-1.5">
          {ticket.isUsed ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-400" />
              <span className="text-neutral-300">USED</span>
            </>
          ) : ticket.isForSale ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span className="text-amber-400">RESALE</span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-white">VALID</span>
            </>
          )}
        </span>
      </div>

      {/* Middle Details */}
      <div className="p-5 flex-1 flex flex-col">
        <h3 className="text-lg font-bold text-white line-clamp-2">
          {event?.name || `Konser #${ticket.eventId}`}
        </h3>

        {event && (
          <div className="mt-2 space-y-1 text-xs text-neutral-400">
            <p className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{event.venue}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{event.date}</span>
            </p>
          </div>
        )}

        {/* Metadata Box with Copy Token ID */}
        <div className="bg-black/60 border border-white/10 rounded-lg p-3 mt-4 grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <p className="text-[10px] uppercase text-neutral-400">TOKEN ID</p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-white font-semibold tabular-nums">
                #{String(ticket.id).padStart(4, "0")}
              </span>
              <button
                type="button"
                onClick={handleCopyTokenId}
                className="text-neutral-400 hover:text-white p-0.5 rounded"
                aria-label={`Salin Token ID ${ticket.id}`}
                title="Salin Token ID"
              >
                {copiedId ? (
                  <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3 h-3" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase text-neutral-400">
              {ticket.isStanding ? "AREA" : "SEAT"}
            </p>
            <p className="text-white font-semibold mt-0.5">
              {ticket.seatNumber}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-neutral-400">PRICE</p>
            <p className="text-neutral-200 mt-0.5 tabular-nums">
              {origPrice.idr}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase text-neutral-400">NETWORK</p>
            <p className="text-neutral-200 mt-0.5">Sepolia</p>
          </div>
          {blockHash && (
            <div className="col-span-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase text-neutral-400">
                  BLOCK HASH {blockNumber ? `(#${blockNumber})` : ""}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyBlockHash}
                    className="text-neutral-400 hover:text-white p-0.5 rounded"
                    aria-label="Salin Block Hash"
                    title="Salin Block Hash"
                  >
                    {copiedBlock ? (
                      <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={etherscanBlockUrl(blockHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-neutral-400 hover:text-white p-0.5 rounded"
                    aria-label="Lihat block di Sepolia Etherscan"
                    title="Lihat block di Sepolia Etherscan"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
              <p className="text-emerald-400 mt-0.5 truncate">
                {shortenAddress(blockHash, 10)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Perforated Divider */}
      <div className="ticket-stub-divider px-5 py-4 space-y-2.5">
        <button
          type="button"
          onClick={() => onShowQR(info)}
          className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors ${
            ticket.isUsed
              ? "bg-white/10 text-neutral-400 hover:bg-white/15"
              : "bg-white text-black hover:bg-neutral-200"
          }`}
        >
          <QrCode className="w-4 h-4" aria-hidden="true" />
          Show QR Pass
        </button>

        {!ticket.isUsed && !ticket.isForSale && (
          <button
            type="button"
            onClick={() => onOpenResale(info)}
            disabled={isBusy}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10 disabled:opacity-50 transition-colors"
          >
            <Tag className="w-3.5 h-3.5" aria-hidden="true" />
            Jual di Pasar Resale
          </button>
        )}

        {!ticket.isUsed && ticket.isForSale && (
          <button
            type="button"
            onClick={() => onCancelResale(ticket.id)}
            disabled={isBusy}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs font-medium bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 disabled:opacity-50 transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {isBusy ? "Memproses..." : "Batalkan Penjualan"}
          </button>
        )}
      </div>
    </article>
  );
}
