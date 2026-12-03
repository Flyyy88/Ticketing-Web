"use client";

import { useState, useEffect } from "react";
import { TicketWithEvent } from "@/lib/types";
import { formatIdr, estimateEthFromIdr } from "@/lib/currency";
import { X, ShieldAlert } from "lucide-react";

interface ResaleModalProps {
  info: TicketWithEvent | null;
  onClose: () => void;
  onSubmit: (ticketId: number, resalePriceIdr: bigint) => Promise<void>;
  isSubmitting: boolean;
}

export function ResaleModal({
  info,
  onClose,
  onSubmit,
  isSubmitting,
}: ResaleModalProps) {
  const [priceInput, setPriceInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (info) {
      setPriceInput(info.ticket.originalPriceIdr.toString());
      setErrorMsg("");
    }
  }, [info]);

  useEffect(() => {
    if (!info) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [info, onClose]);

  if (!info) return null;

  const { ticket, event } = info;
  const maxPrice = ticket.originalPriceIdr;

  const parsedNum = Number(priceInput.replace(/[^0-9]/g, ""));
  const isValidNum = Number.isFinite(parsedNum) && parsedNum > 0;
  const exceedsMax = isValidNum && BigInt(parsedNum) > maxPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidNum) {
      setErrorMsg("Masukkan nominal harga IDR yang valid (> Rp 0).");
      return;
    }
    if (BigInt(parsedNum) > maxPrice) {
      setErrorMsg(
        `Anti-Calo: Harga resale tidak boleh melebihi harga asli (${formatIdr(maxPrice)}).`
      );
      return;
    }
    setErrorMsg("");
    await onSubmit(ticket.id, BigInt(parsedNum));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="resale-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0A0A0A] border border-white/15 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between">
          <h3 id="resale-modal-title" className="text-base font-bold text-white">
            List Ticket for Resale
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
            aria-label="Tutup modal resale"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-xl bg-black border border-white/10 p-4 text-xs space-y-1">
            <p className="font-bold text-white text-sm">
              {event?.name || `Konser #${ticket.eventId}`}
            </p>
            <p className="text-neutral-400">
              {ticket.tierName} • Seat{" "}
              <span className="font-mono text-white">{ticket.seatNumber}</span>
            </p>
            <p className="text-neutral-400 pt-1">
              Max Price (Original):{" "}
              <span className="font-mono text-white font-semibold tabular-nums">
                {formatIdr(maxPrice)}
              </span>
            </p>
          </div>

          <div>
            <label
              htmlFor="resale-price-input"
              className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-2"
            >
              Resale Price (IDR)
            </label>
            <input
              id="resale-price-input"
              type="number"
              min={1}
              step={1000}
              value={priceInput}
              onChange={(e) => {
                setPriceInput(e.target.value);
                setErrorMsg("");
              }}
              className={`w-full px-3.5 py-2.5 rounded-lg bg-black border text-sm font-mono text-white ${
                exceedsMax ? "border-red-500" : "border-white/15 focus:border-white/40"
              }`}
              required
            />
            {isValidNum && (
              <p className="text-xs text-neutral-400 mt-1.5 font-mono tabular-nums">
                {formatIdr(parsedNum)} ({estimateEthFromIdr(parsedNum)})
              </p>
            )}
          </div>

          {(exceedsMax || errorMsg) && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 flex items-start gap-2 text-xs text-red-400">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {errorMsg ||
                  `Anti-Calo: Harga tidak boleh melebihi ${formatIdr(maxPrice)}.`}
              </span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || exceedsMax || !isValidNum}
              className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-neutral-200 disabled:opacity-45"
            >
              {isSubmitting ? "Processing..." : "Confirm Listing"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
