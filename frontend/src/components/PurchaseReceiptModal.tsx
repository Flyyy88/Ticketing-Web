"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PurchaseReceipt } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { etherscanBlockUrl, etherscanTxUrl } from "@/lib/format";
import {
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  X,
  Ticket,
} from "lucide-react";

interface PurchaseReceiptModalProps {
  receipt: PurchaseReceipt | null;
  onClose: () => void;
}

export function PurchaseReceiptModal({
  receipt,
  onClose,
}: PurchaseReceiptModalProps) {
  const [copiedField, setCopiedField] = useState<"block" | "tx" | null>(null);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const price = formatIdrWithEth(receipt.priceIdr);

  const handleCopy = async (value: string, field: "block" | "tx") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="purchase-receipt-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-[#0A0A0A] border border-white/15 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-white/10 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2
              className="w-7 h-7 text-emerald-500 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                CONFIRMED ON SEPOLIA
              </p>
              <h3
                id="purchase-receipt-title"
                className="text-lg font-bold text-white mt-0.5"
              >
                Tiket Berhasil Dicetak On-Chain
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
            aria-label="Tutup bukti transaksi"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Ticket Summary */}
          <div className="rounded-xl bg-black border border-white/10 p-4 grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                Event
              </p>
              <p className="text-sm font-bold text-white mt-0.5">
                {receipt.eventName}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                Tier &amp; Seat
              </p>
              <p className="font-mono text-white font-semibold mt-0.5">
                {receipt.tierName} ({receipt.seatLabel})
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                Recorded Price
              </p>
              <p className="font-mono text-white font-semibold mt-0.5 tabular-nums">
                {price.idr}
              </p>
            </div>
          </div>

          {/* Blockchain Proof: Block Number, Block Hash, Tx Hash */}
          <div className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              BLOCKCHAIN PROOF (ETHEREUM SEPOLIA)
            </p>

            {/* Block Number */}
            <div className="rounded-xl bg-black border border-white/10 p-3.5 flex items-center justify-between text-xs">
              <span className="text-neutral-400">Block Number</span>
              <a
                href={etherscanBlockUrl(receipt.blockNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-mono font-semibold text-white hover:underline tabular-nums"
              >
                #{receipt.blockNumber}
                <ExternalLink className="w-3 h-3 text-neutral-400" aria-hidden="true" />
              </a>
            </div>

            {/* Block Hash (Full Copyable) */}
            <div className="rounded-xl bg-black border border-emerald-500/30 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  Block Hash
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(receipt.blockHash, "block")}
                    className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white"
                  >
                    {copiedField === "block" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <a
                    href={etherscanBlockUrl(receipt.blockHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white"
                  >
                    Etherscan
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
              <p className="font-mono text-xs text-white break-all leading-relaxed">
                {receipt.blockHash}
              </p>
            </div>

            {/* Transaction Hash */}
            <div className="rounded-xl bg-black border border-white/10 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  Transaction Hash
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(receipt.txHash, "tx")}
                    className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white"
                  >
                    {copiedField === "tx" ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <a
                    href={etherscanTxUrl(receipt.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white"
                  >
                    Etherscan
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
              <p className="font-mono text-xs text-neutral-300 break-all leading-relaxed">
                {receipt.txHash}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <Link
              href="/my-tickets"
              onClick={onClose}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
            >
              <Ticket className="w-4 h-4" aria-hidden="true" />
              Buka My Tickets &amp; QR
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
