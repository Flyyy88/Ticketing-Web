"use client";

import { useWeb3 } from "@/context/Web3Context";
import { etherscanBlockUrl, etherscanTxUrl, shortenAddress } from "@/lib/format";
import { Loader2, X, ExternalLink } from "lucide-react";

export function ToastContainer() {
  const { toasts, dismissToast } = useWeb3();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const indicator =
          toast.type === "loading" ? (
            <Loader2
              className="w-4 h-4 text-white animate-spin shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : toast.type === "success" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
          ) : toast.type === "error" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 mt-1.5" />
          ) : (
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 shrink-0 mt-1.5" />
          );

        return (
          <div
            key={toast.id}
            className="rounded-xl bg-[#0D0D0D] border border-white/15 shadow-2xl p-4 flex items-start gap-3 text-white"
          >
            {indicator}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed break-words">
                  {toast.description}
                </p>
              )}
              {toast.blockHash && (
                <a
                  href={etherscanBlockUrl(toast.blockHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400 hover:underline"
                >
                  Block {toast.blockNumber ? `#${toast.blockNumber} • ` : ""}
                  {shortenAddress(toast.blockHash, 6)}
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {toast.txHash && (
                <div>
                  <a
                    href={etherscanTxUrl(toast.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono text-white hover:underline mt-1"
                  >
                    View on Sepolia Etherscan
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-neutral-400 hover:text-white p-1 rounded"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
