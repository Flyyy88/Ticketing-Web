"use client";

import { useCallback, useEffect, useState } from "react";
import { useWeb3 } from "@/context/Web3Context";
import { CONTRACT_ADDRESS, parseTicket } from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { ConcertEvent, Ticket, TicketWithEvent } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import { parseContractError, shortenAddress } from "@/lib/format";
import {
  Armchair,
  Users,
  Calendar,
  MapPin,
  RefreshCw,
  Tag,
} from "lucide-react";

export default function ResaleMarketPage() {
  const {
    account,
    isSepolia,
    readContract,
    contractConfigured,
    getWriteContract,
    connectWallet,
    switchToSepolia,
    addToast,
    updateToast,
  } = useWeb3();

  const [listings, setListings] = useState<TicketWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState<number | null>(null);

  const loadResale = useCallback(async () => {
    if (!readContract || !contractConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [rawTickets, evRes] = await Promise.all([
        readContract.getResaleTickets(),
        fetch("/api/events").then((r) => (r.ok ? r.json() : { events: [] })),
      ]);

      const eventMap = new Map<number, ConcertEvent>();
      if (Array.isArray(evRes.events)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        evRes.events.forEach((row: any) => {
          const ev = mapSupabaseEvent(row);
          eventMap.set(ev.id, ev);
        });
      }

      const parsed: Ticket[] = rawTickets.map(parseTicket);
      setListings(
        parsed
          .map((t) => ({
            ticket: t,
            event: eventMap.get(t.eventId) ?? null,
          }))
          .reverse()
      );
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, [contractConfigured, readContract]);

  useEffect(() => {
    loadResale();
  }, [loadResale]);

  const handleBuyResale = async (info: TicketWithEvent) => {
    setBuyingId(info.ticket.id);
    const toastId = addToast({
      type: "loading",
      title: "Menunggu Konfirmasi MetaMask...",
      description: `Membeli Tiket #${info.ticket.id} (${info.ticket.seatNumber}), 0 ETH + gas fee.`,
    });
    try {
      const contract = await getWriteContract();
      const tx = await contract.buyResaleTicket(info.ticket.id);
      updateToast(toastId, {
        title: "Memproses Pengalihan Kepemilikan di Sepolia...",
        txHash: tx.hash,
      });
      const receipt = await tx.wait();
      const blockHash = String(receipt?.blockHash || "");
      const blockNumber = Number(receipt?.blockNumber || 0);

      // Simpan catatan lokal sebagai cache instan untuk akun penjual (digabung dengan log on-chain)
      try {
        const storageKey = `resale_sold_cache_${CONTRACT_ADDRESS.toLowerCase()}`;
        const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
        const entry = {
          ticketId: info.ticket.id,
          eventId: info.ticket.eventId,
          tierName: info.ticket.tierName,
          seatNumber: info.ticket.seatNumber,
          seller: info.ticket.owner.toLowerCase(),
          buyer: (account || "").toLowerCase(),
          resalePriceIdr: info.ticket.resalePriceIdr.toString(),
          txHash: tx.hash,
          blockHash,
          blockNumber,
        };
        const deduped = [
          entry,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ...existing.filter((x: any) => x.txHash !== tx.hash),
        ];
        localStorage.setItem(storageKey, JSON.stringify(deduped.slice(0, 50)));
      } catch {
        // Ignore storage errors
      }

      updateToast(toastId, {
        type: "success",
        title: "Tiket Resale Berhasil Dibeli",
        description: `Tiket #${info.ticket.id} (${info.ticket.seatNumber}) kini resmi milikmu.`,
        txHash: tx.hash,
        blockHash,
        blockNumber,
      });
      await loadResale();
    } catch (err) {
      updateToast(toastId, {
        type: "error",
        title: "Pembelian Resale Gagal",
        description: parseContractError(err),
      });
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 pt-12 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            ANTI-CALO: MAX 100% ORIGINAL PRICE
          </p>
          <h1 className="text-3xl font-bold text-white tracking-tight mt-2">
            Official Resale Market
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Beli tiket resale dengan jaminan harga tidak melebihi harga asli dan
            pengalihan kepemilikan on-chain.
          </p>
        </div>

        <button
          type="button"
          onClick={loadResale}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 rounded-2xl shimmer-dark border border-white/10"
            />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-2">
          <Tag
            className="w-8 h-8 mx-auto text-neutral-400"
            aria-hidden="true"
          />
          <h2 className="text-base font-bold text-white">
            Belum Ada Tiket di Pasar Resale
          </h2>
          <p className="text-xs text-neutral-400">
            Tiket yang didaftarkan oleh penonton di halaman My Tickets akan
            muncul otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((info) => {
            const { ticket, event } = info;
            const orig = formatIdrWithEth(ticket.originalPriceIdr);
            const resale = formatIdrWithEth(ticket.resalePriceIdr);
            const isOwn = account?.toLowerCase() === ticket.owner.toLowerCase();
            const isDiscounted = ticket.resalePriceIdr < ticket.originalPriceIdr;

            return (
              <article
                key={ticket.id}
                className="bg-[#0A0A0A] rounded-2xl border border-white/10 hover:border-white/20 transition-colors overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-black border border-white/10 text-neutral-200 tabular-nums">
                      #{String(ticket.id).padStart(4, "0")}
                    </span>
                    <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white">
                      {ticket.tierName}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-white line-clamp-2">
                      {event?.name || `Konser #${ticket.eventId}`}
                    </h3>
                    {event && (
                      <div className="mt-2 space-y-1 text-xs text-neutral-400">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                          {event.date}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          {event.venue}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-black border border-white/10 rounded-lg p-3">
                    <div className="inline-flex items-center gap-2">
                      {ticket.isStanding ? (
                        <Users className="w-4 h-4 text-neutral-300" aria-hidden="true" />
                      ) : (
                        <Armchair className="w-4 h-4 text-neutral-300" aria-hidden="true" />
                      )}
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">
                          {ticket.isStanding ? "Standing" : "Seat"}
                        </p>
                        <p className="text-xs font-mono font-semibold text-white">
                          {ticket.seatNumber}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-[10px] text-neutral-400 uppercase">
                        Seller
                      </p>
                      <p className="text-xs font-mono text-neutral-200">
                        {shortenAddress(ticket.owner)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="ticket-stub-divider p-5 space-y-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                        Original
                      </p>
                      <p
                        className={`text-xs font-mono tabular-nums ${
                          isDiscounted
                            ? "line-through text-neutral-500"
                            : "text-neutral-300"
                        }`}
                      >
                        {orig.idr}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-400">
                        Resale Price
                      </p>
                      <p className="text-base font-mono font-bold text-white tabular-nums">
                        {resale.idr}
                      </p>
                      <p className="text-[10px] font-mono text-neutral-400 tabular-nums">
                        {resale.ethEstimate}
                      </p>
                    </div>
                  </div>

                  {!account ? (
                    <button
                      type="button"
                      onClick={connectWallet}
                      className="w-full min-h-[42px] py-2.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200"
                    >
                      Connect Wallet
                    </button>
                  ) : !isSepolia ? (
                    <button
                      type="button"
                      onClick={switchToSepolia}
                      className="w-full min-h-[42px] py-2.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200"
                    >
                      Switch to Sepolia
                    </button>
                  ) : isOwn ? (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[42px] py-2.5 rounded-lg bg-white/5 border border-white/10 text-neutral-400 text-xs font-medium"
                    >
                      Your Own Listing
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={buyingId === ticket.id}
                      onClick={() => handleBuyResale(info)}
                      className="w-full min-h-[42px] py-2.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 disabled:opacity-45"
                    >
                      {buyingId === ticket.id
                        ? "Processing..."
                        : "Buy Resale Ticket"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
