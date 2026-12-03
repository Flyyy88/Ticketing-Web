"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { TicketWithEvent, QRPayload } from "@/lib/types";
import { CONTRACT_ADDRESS } from "@/lib/contract";
import { etherscanBlockUrl, shortenAddress } from "@/lib/format";
import { X, Download, Copy, Check, ExternalLink } from "lucide-react";

interface QRModalProps {
  info: TicketWithEvent | null;
  onClose: () => void;
}

export function QRModal({ info, onClose }: QRModalProps) {
  const qrWrapRef = useRef<HTMLDivElement>(null);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [copiedBlock, setCopiedBlock] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!info) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [info, onClose]);

  if (!info) return null;

  const { ticket, event, blockHash, blockNumber } = info;
  const eventTitle = event?.name || `Konser #${ticket.eventId}`;

  const payload: QRPayload = {
    app: "WEB3_TICKET_V1",
    contract: CONTRACT_ADDRESS,
    ticketId: ticket.id,
    eventId: ticket.eventId,
    seatNumber: ticket.seatNumber,
    owner: ticket.owner,
  };

  const handleCopyOwner = async () => {
    try {
      await navigator.clipboard.writeText(ticket.owner);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPng = async () => {
    const svgEl = qrWrapRef.current?.querySelector("svg");
    if (!svgEl) return;

    setDownloading(true);
    try {
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(svgEl);
      const svgBlob = new Blob([svgString], {
        type: "image/svg+xml;charset=utf-8",
      });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Gagal memuat gambar QR."));
        img.src = svgUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = 760;
      canvas.height = 1040;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Pure black monochrome boarding pass background
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Inner card container
      ctx.fillStyle = "#0A0A0A";
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(36, 36, 688, 968, 28);
      ctx.fill();
      ctx.stroke();

      // Header wordmark
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 26px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("TICKETING", 76, 102);

      ctx.fillStyle = "#A3A3A3";
      ctx.font = "600 18px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`TOKEN #${String(ticket.id).padStart(4, "0")}`, 684, 100);

      // Divider
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(76, 128);
      ctx.lineTo(684, 128);
      ctx.stroke();

      // Event title
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 32px sans-serif";
      ctx.textAlign = "left";
      const clippedTitle =
        eventTitle.length > 34 ? `${eventTitle.slice(0, 33)}...` : eventTitle;
      ctx.fillText(clippedTitle, 76, 184);

      ctx.fillStyle = "#A3A3A3";
      ctx.font = "500 20px sans-serif";
      ctx.fillText(event?.venue || "Stadion Utama GBK", 76, 222);
      ctx.fillText(event?.date || "Sepolia On-Chain Pass", 76, 254);

      // Metadata grid box
      ctx.fillStyle = "#000000";
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.roundRect(76, 284, 608, 104, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#A3A3A3";
      ctx.font = "600 14px sans-serif";
      ctx.fillText("TIER", 104, 318);
      ctx.fillText("SEAT / AREA", 380, 318);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 24px monospace";
      ctx.fillText(ticket.tierName, 104, 356);
      ctx.fillText(ticket.seatNumber, 380, 356);

      // Dashed tear line
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "rgba(255,255,255,0.2)";
      ctx.beginPath();
      ctx.moveTo(76, 434);
      ctx.lineTo(684, 434);
      ctx.stroke();
      ctx.setLineDash([]);

      // White QR container
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(190, 474, 380, 380, 20);
      ctx.fill();
      ctx.drawImage(img, 220, 504, 320, 320);

      // Footer owner & verification text
      ctx.fillStyle = "#A3A3A3";
      ctx.font = "500 18px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`Owner: ${shortenAddress(ticket.owner, 8)}`, 380, 900);

      if (blockHash) {
        ctx.fillStyle = "#E5E5E5";
        ctx.font = "500 15px monospace";
        ctx.fillText(
          `Block ${blockNumber ? `#${blockNumber} • ` : ""}${shortenAddress(blockHash, 12)}`,
          380,
          930
        );
      }

      ctx.fillStyle = "#22C55E";
      ctx.font = "600 17px sans-serif";
      ctx.fillText("ON-CHAIN OWNERSHIP VERIFIED (SEPOLIA)", 380, 964);

      URL.revokeObjectURL(svgUrl);

      const link = document.createElement("a");
      link.download = `tiket-${String(ticket.id).padStart(4, "0")}-${ticket.seatNumber}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-[#0A0A0A] border border-white/15 rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
          aria-label="Tutup modal QR"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
          QR ENTRY PASS
        </p>

        {/* High-Contrast Solid White QR Container */}
        <div
          ref={qrWrapRef}
          className="bg-white p-4 rounded-xl inline-block my-5"
        >
          <QRCodeSVG
            value={JSON.stringify(payload)}
            size={210}
            level="M"
            includeMargin={false}
          />
        </div>

        <h3 id="qr-modal-title" className="text-base font-bold text-white">
          {eventTitle} • {ticket.tierName}
        </h3>

        <div className="mt-3 flex items-center justify-center gap-2 font-mono text-xs">
          <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-white tabular-nums">
            #{String(ticket.id).padStart(4, "0")}
          </span>
          <span className="px-2.5 py-1 rounded bg-white text-black font-semibold">
            {ticket.seatNumber}
          </span>
        </div>

        <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-mono text-neutral-400">
          <span>{shortenAddress(ticket.owner, 6)}</span>
          <button
            type="button"
            onClick={handleCopyOwner}
            className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white"
            aria-label="Salin alamat wallet pemilik"
            title="Salin alamat wallet"
          >
            {copiedAddr ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {blockHash && (
          <div className="mt-3 rounded-lg bg-black border border-white/10 px-3 py-2 text-left">
            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              <span>Block Hash {blockNumber ? `(#${blockNumber})` : ""}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(blockHash);
                      setCopiedBlock(true);
                      setTimeout(() => setCopiedBlock(false), 1800);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="text-neutral-400 hover:text-white"
                  aria-label="Salin Block Hash"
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
                  className="text-neutral-400 hover:text-white"
                  aria-label="Lihat block di Etherscan"
                >
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </div>
            <p className="font-mono text-[11px] text-emerald-400 truncate mt-0.5">
              {shortenAddress(blockHash, 12)}
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadPng}
          className="mt-4 w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-50 transition-colors"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          {downloading ? "Menyiapkan PNG..." : "Simpan E-Ticket (.PNG)"}
        </button>

        <div className="mt-4 pt-4 border-t border-white/10 inline-flex items-center gap-2 text-xs text-neutral-300">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          On-Chain Ownership Verified
        </div>
      </div>
    </div>
  );
}
