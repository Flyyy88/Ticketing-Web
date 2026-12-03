"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BrowserProvider, Contract, EventLog } from "ethers";
import { useWeb3 } from "@/context/Web3Context";
import {
  CONCERT_TICKET_ABI,
  CONTRACT_ADDRESS,
  parseTicket,
} from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { ConcertEvent, Ticket, TicketWithEvent } from "@/lib/types";
import { formatIdrWithEth } from "@/lib/currency";
import {
  etherscanBlockUrl,
  etherscanTxUrl,
  parseContractError,
  shortenAddress,
} from "@/lib/format";
import { TicketCard } from "@/components/TicketCard";
import { QRModal } from "@/components/QRModal";
import { ResaleModal } from "@/components/ResaleModal";
import {
  Wallet,
  Ticket as TicketIcon,
  RefreshCw,
  ExternalLink,
  Armchair,
  History,
  Copy,
  Check,
  ReceiptText,
} from "lucide-react";

interface SoldResaleRecord {
  ticketId: number;
  buyer: string;
  resalePriceIdr: bigint;
  txHash: string;
  blockHash?: string;
  blockNumber?: number;
  ticket: Ticket | null;
  event: ConcertEvent | null;
}

interface PurchaseHistoryRecord {
  ticketId: number;
  eventId: number;
  eventName: string;
  tierName: string;
  seatNumber: string;
  priceIdr: bigint;
  txHash: string;
  blockHash: string;
  blockNumber: number;
}

type TicketFilter = "all" | "active" | "used" | "purchases" | "sold";

export default function MyTicketsPage() {
  const {
    account,
    readContract,
    contractConfigured,
    getWriteContract,
    connectWallet,
    addToast,
    updateToast,
  } = useWeb3();

  const [filter, setFilter] = useState<TicketFilter>("all");
  const [tickets, setTickets] = useState<TicketWithEvent[]>([]);
  const [purchaseHistory, setPurchaseHistory] = useState<
    PurchaseHistoryRecord[]
  >([]);
  const [soldHistory, setSoldHistory] = useState<SoldResaleRecord[]>([]);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [qrInfo, setQrInfo] = useState<TicketWithEvent | null>(null);
  const [resaleInfo, setResaleInfo] = useState<TicketWithEvent | null>(null);
  const [busyTicketId, setBusyTicketId] = useState<number | null>(null);

  const loadMyTickets = useCallback(async () => {
    if (!account || !readContract || !contractConfigured) {
      setTickets([]);
      setPurchaseHistory([]);
      setSoldHistory([]);
      return;
    }
    setLoading(true);
    try {
      const [rawList, evRes] = await Promise.all([
        readContract.getTicketsByOwner(account),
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

      // Baca cache lokal blockHash pembelian tiket
      let localMintBlocks: Record<
        string,
        {
          ticketId?: number;
          eventId?: number;
          tierName?: string;
          seatNumber?: string;
          priceIdr?: string;
          buyer?: string;
          blockHash?: string;
          blockNumber?: number;
          txHash?: string;
        }
      > = {};
      try {
        const mintKey = `ticket_mint_blocks_${CONTRACT_ADDRESS.toLowerCase()}`;
        localMintBlocks = JSON.parse(localStorage.getItem(mintKey) || "{}");
      } catch {
        localMintBlocks = {};
      }

      const parsed: Ticket[] = rawList.map(parseTicket);
      const ownedById = new Map<number, Ticket>();
      parsed.forEach((t) => ownedById.set(t.id, t));

      const initialOwned: TicketWithEvent[] = parsed
        .map((t) => {
          const cachedMeta = localMintBlocks[String(t.id)];
          return {
            ticket: t,
            event: eventMap.get(t.eventId) ?? null,
            blockHash: cachedMeta?.blockHash,
            blockNumber: cachedMeta?.blockNumber,
            txHash: cachedMeta?.txHash,
          };
        })
        .reverse();

      setTickets(initialOwned);
      setLoading(false);

      // Hydrate blockHash & Riwayat Pembelian (TicketPurchased) di background
      (async () => {
        const purchaseMap = new Map<number, PurchaseHistoryRecord>();

        // 1. Seed dari cache lokal milik wallet ini
        Object.entries(localMintBlocks).forEach(([tidStr, meta]) => {
          const tid = Number(meta.ticketId || tidStr);
          if (
            tid > 0 &&
            meta.blockHash &&
            (!meta.buyer ||
              meta.buyer.toLowerCase() === account.toLowerCase())
          ) {
            const ownedT = ownedById.get(tid);
            const evId = Number(meta.eventId || ownedT?.eventId || 0);
            purchaseMap.set(tid, {
              ticketId: tid,
              eventId: evId,
              eventName: eventMap.get(evId)?.name || `Konser #${evId}`,
              tierName: meta.tierName || ownedT?.tierName || "-",
              seatNumber: meta.seatNumber || ownedT?.seatNumber || "-",
              priceIdr: BigInt(
                meta.priceIdr || ownedT?.originalPriceIdr || 0
              ),
              txHash: meta.txHash || "",
              blockHash: meta.blockHash,
              blockNumber: Number(meta.blockNumber || 0),
            });
          }
        });

        const queryMintLogs = async (targetContract: Contract) => {
          const provider = targetContract.runner?.provider;
          const latestBlock = provider ? await provider.getBlockNumber() : 0;
          const evFilter = targetContract.filters.TicketPurchased();
          for (const span of [45000, 9500, 1500]) {
            try {
              const fromBlock = latestBlock > span ? latestBlock - span : 0;
              return await targetContract.queryFilter(
                evFilter,
                fromBlock,
                "latest"
              );
            } catch {
              // Try smaller span
            }
          }
          return [];
        };

        try {
          let logs = await queryMintLogs(readContract);
          if (
            logs.length === 0 &&
            typeof window !== "undefined" &&
            window.ethereum
          ) {
            try {
              const mmProvider = new BrowserProvider(window.ethereum);
              const mmContract = new Contract(
                CONTRACT_ADDRESS,
                CONCERT_TICKET_ABI,
                mmProvider
              );
              logs = await queryMintLogs(mmContract);
            } catch {
              // Ignore
            }
          }

          if (logs.length > 0) {
            const blockByTicket = new Map<
              number,
              { blockHash: string; blockNumber: number; txHash: string }
            >();

            logs.forEach((log) => {
              const evLog = log as EventLog;
              const tid = Number(evLog.args?.[0] ?? 0);
              const evId = Number(evLog.args?.[1] ?? 0);
              const seatNum = String(evLog.args?.[3] ?? "");
              const buyerAddr = String(evLog.args?.[4] ?? "");
              const priceIdr = BigInt(evLog.args?.[5] ?? 0);

              if (tid > 0 && log.blockHash) {
                blockByTicket.set(tid, {
                  blockHash: log.blockHash,
                  blockNumber: log.blockNumber,
                  txHash: log.transactionHash,
                });

                if (buyerAddr.toLowerCase() === account.toLowerCase()) {
                  const ownedT = ownedById.get(tid);
                  const cached = localMintBlocks[String(tid)];
                  purchaseMap.set(tid, {
                    ticketId: tid,
                    eventId: evId,
                    eventName: eventMap.get(evId)?.name || `Konser #${evId}`,
                    tierName: ownedT?.tierName || cached?.tierName || "Ticket",
                    seatNumber: seatNum || ownedT?.seatNumber || "-",
                    priceIdr,
                    txHash: log.transactionHash,
                    blockHash: log.blockHash,
                    blockNumber: log.blockNumber,
                  });
                }
              }
            });

            if (blockByTicket.size > 0) {
              setTickets((prev) =>
                prev.map((item) => {
                  const meta = blockByTicket.get(item.ticket.id);
                  if (!meta) return item;
                  return {
                    ...item,
                    blockHash: meta.blockHash,
                    blockNumber: meta.blockNumber,
                    txHash: meta.txHash,
                  };
                })
              );
            }
          }
        } catch {
          // Ignore background hydration error
        }

        const sortedPurchases = Array.from(purchaseMap.values()).sort(
          (a, b) => b.ticketId - a.ticketId
        );
        setPurchaseHistory(sortedPurchases);
      })();

      // Muat log TicketResold on-chain (dengan adaptive block range + fallback MetaMask provider + cache lokal)
      (async () => {
        const mergedMap = new Map<string, SoldResaleRecord>();

        // 1. Baca cache lokal terlebih dahulu agar langsung tampil jika RPC membatasi eth_getLogs
        try {
          const storageKey = `resale_sold_cache_${CONTRACT_ADDRESS.toLowerCase()}`;
          const cached = JSON.parse(localStorage.getItem(storageKey) || "[]");
          if (Array.isArray(cached)) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            for (const c of cached as any[]) {
              if (
                String(c.seller || "").toLowerCase() === account.toLowerCase()
              ) {
                const key = `${c.txHash}-${c.ticketId}`;
                mergedMap.set(key, {
                  ticketId: Number(c.ticketId),
                  buyer: String(c.buyer || ""),
                  resalePriceIdr: BigInt(c.resalePriceIdr || 0),
                  txHash: String(c.txHash || ""),
                  blockHash: c.blockHash ? String(c.blockHash) : undefined,
                  blockNumber: c.blockNumber ? Number(c.blockNumber) : undefined,
                  ticket: {
                    id: Number(c.ticketId),
                    eventId: Number(c.eventId || 0),
                    tierId: 0,
                    tierName: String(c.tierName || ""),
                    zoneCode: "",
                    isStanding: false,
                    seatNumber: String(c.seatNumber || ""),
                    originalPriceIdr: BigInt(c.resalePriceIdr || 0),
                    organizer: "",
                    owner: String(c.buyer || ""),
                    isUsed: false,
                    isForSale: false,
                    resalePriceIdr: 0n,
                    purchasedAt: 0,
                  },
                  event: eventMap.get(Number(c.eventId || 0)) ?? null,
                });
              }
            }
          }
        } catch {
          // Ignore cache read error
        }

        // 2. Query on-chain logs dengan adaptive block range (45000 -> 9500 -> 1500)
        const queryOnChainLogs = async (targetContract: Contract) => {
          const provider = targetContract.runner?.provider;
          const latestBlock = provider ? await provider.getBlockNumber() : 0;
          const evFilter = targetContract.filters.TicketResold(null, account);

          for (const span of [45000, 9500, 1500]) {
            try {
              const fromBlock = latestBlock > span ? latestBlock - span : 0;
              return await targetContract.queryFilter(
                evFilter,
                fromBlock,
                "latest"
              );
            } catch {
              // Coba rentang blok lebih kecil jika RPC membatasi eth_getLogs
            }
          }
          return [];
        };

        try {
          let logs = await queryOnChainLogs(readContract);

          // Jika public RPC kosong/gagal, coba lewat provider MetaMask
          if (
            logs.length === 0 &&
            typeof window !== "undefined" &&
            window.ethereum
          ) {
            try {
              const mmProvider = new BrowserProvider(window.ethereum);
              const mmContract = new Contract(
                CONTRACT_ADDRESS,
                CONCERT_TICKET_ABI,
                mmProvider
              );
              logs = await queryOnChainLogs(mmContract);
            } catch {
              // Ignore MetaMask fallback failure
            }
          }

          await Promise.all(
            logs.map(async (log) => {
              const evLog = log as EventLog;
              const ticketId = Number(evLog.args?.[0] ?? 0);
              const buyer = String(evLog.args?.[2] ?? "");
              const resalePriceIdr = BigInt(evLog.args?.[3] ?? 0);

              let ticketObj: Ticket | null = null;
              try {
                const rawT = await readContract.getTicket(ticketId);
                ticketObj = parseTicket(rawT);
              } catch {
                // Optional
              }

              const key = `${log.transactionHash}-${ticketId}`;
              mergedMap.set(key, {
                ticketId,
                buyer,
                resalePriceIdr,
                txHash: log.transactionHash,
                blockHash: log.blockHash || undefined,
                blockNumber: log.blockNumber || undefined,
                ticket: ticketObj,
                event: ticketObj
                  ? (eventMap.get(ticketObj.eventId) ?? null)
                  : null,
              });
            })
          );
        } catch {
          // Keep cached entries if RPC fails
        }

        setSoldHistory(Array.from(mergedMap.values()).reverse());
      })();
    } catch {
      setTickets([]);
      setLoading(false);
    }
  }, [account, contractConfigured, readContract]);

  useEffect(() => {
    loadMyTickets();
  }, [loadMyTickets]);

  const handleListResale = async (ticketId: number, resalePriceIdr: bigint) => {
    setBusyTicketId(ticketId);
    const toastId = addToast({
      type: "loading",
      title: "Menunggu Konfirmasi MetaMask...",
      description: `Mendaftarkan Tiket #${ticketId} ke Pasar Official Resale.`,
    });
    try {
      const contract = await getWriteContract();
      const tx = await contract.listTicketForResale(ticketId, resalePriceIdr);
      updateToast(toastId, { title: "Memproses di Sepolia...", txHash: tx.hash });
      await tx.wait();
      updateToast(toastId, {
        type: "success",
        title: "Tiket Terdaftar di Pasar Resale",
        txHash: tx.hash,
      });
      setResaleInfo(null);
      await loadMyTickets();
    } catch (err) {
      updateToast(toastId, {
        type: "error",
        title: "Gagal Mendaftarkan Resale",
        description: parseContractError(err),
      });
    } finally {
      setBusyTicketId(null);
    }
  };

  const handleCancelResale = async (ticketId: number) => {
    setBusyTicketId(ticketId);
    const toastId = addToast({
      type: "loading",
      title: "Menunggu Konfirmasi MetaMask...",
      description: `Membatalkan penjualan Tiket #${ticketId}.`,
    });
    try {
      const contract = await getWriteContract();
      const tx = await contract.cancelResale(ticketId);
      updateToast(toastId, { title: "Memproses di Sepolia...", txHash: tx.hash });
      await tx.wait();
      updateToast(toastId, {
        type: "success",
        title: "Penjualan Resale Dibatalkan",
        txHash: tx.hash,
      });
      await loadMyTickets();
    } catch (err) {
      updateToast(toastId, {
        type: "error",
        title: "Gagal Membatalkan Resale",
        description: parseContractError(err),
      });
    } finally {
      setBusyTicketId(null);
    }
  };

  const activePassesCount = tickets.filter((t) => !t.ticket.isUsed).length;
  const checkedInCount = tickets.filter((t) => t.ticket.isUsed).length;

  const filteredTickets = tickets.filter((item) => {
    if (filter === "active") return !item.ticket.isUsed;
    if (filter === "used") return item.ticket.isUsed;
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 pt-12 pb-24">
      {/* Header & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            My Tickets
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            Kelola pass konser on-chain, QR masuk, dan riwayat penjualan resale.
          </p>
        </div>

        {account && (
          <div className="flex items-center gap-2 flex-wrap">
            <div
              role="tablist"
              className="bg-[#0A0A0A] border border-white/10 p-1 rounded-lg inline-flex gap-1"
            >
              {(
                [
                  { id: "all", label: `All (${tickets.length})` },
                  { id: "active", label: `Active (${activePassesCount})` },
                  { id: "used", label: `Used (${checkedInCount})` },
                  { id: "purchases", label: `Purchases (${purchaseHistory.length})` },
                  { id: "sold", label: `Sold (${soldHistory.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? "bg-white text-black"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadMyTickets}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-white hover:bg-white/10 inline-flex items-center gap-1.5"
              aria-label="Muat ulang tiket"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {!account ? (
        <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-4">
          <Wallet
            className="w-8 h-8 mx-auto text-neutral-400"
            aria-hidden="true"
          />
          <h2 className="text-lg font-bold text-white">Connect Your Wallet</h2>
          <p className="text-xs text-neutral-400">
            Hubungkan MetaMask untuk melihat e-ticket on-chain dan riwayat
            penjualan resale milikmu.
          </p>
          <button
            type="button"
            onClick={connectWallet}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-black text-sm font-medium hover:bg-neutral-200 transition-colors"
          >
            <Wallet className="w-4 h-4" aria-hidden="true" />
            Connect Wallet
          </button>
        </div>
      ) : (
        <>
          {/* Wallet Summary Strip (Compact 4-Stat Row including Sold Resale) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
            <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                OWNED TICKETS
              </p>
              <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {tickets.length}
              </p>
            </div>
            <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                ACTIVE PASSES
              </p>
              <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {activePassesCount}
              </p>
            </div>
            <div className="bg-[#0A0A0A] border border-white/10 rounded-xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                CHECKED IN
              </p>
              <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {checkedInCount}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFilter("sold")}
              className="text-left bg-[#0A0A0A] border border-white/10 hover:border-emerald-500/40 rounded-xl p-5 transition-colors"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                SOLD RESALE
              </p>
              <p className="text-2xl font-bold text-white mt-1.5 tabular-nums">
                {soldHistory.length}
              </p>
            </button>
          </div>

          {/* Notifikasi jelas di tab All/Active jika akun punya tiket yang terjual di Pasar Resale */}
          {soldHistory.length > 0 && filter !== "sold" && (
            <div className="mb-8 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm text-white">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  <strong className="tabular-nums">{soldHistory.length}</strong>{" "}
                  tiket yang kamu jual di Pasar Resale sudah berhasil terjual.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFilter("sold")}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 shrink-0"
              >
                Lihat Tiket Terjual
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-80 rounded-2xl shimmer-dark border border-white/10"
                />
              ))}
            </div>
          ) : filter === "purchases" ? (
            purchaseHistory.length === 0 ? (
              <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-2">
                <ReceiptText
                  className="w-8 h-8 mx-auto text-neutral-400"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-white">
                  Belum Ada Riwayat Pembelian
                </h2>
                <p className="text-xs text-neutral-400">
                  Setiap transaksi pembelian tiket perdana beserta Block Hash
                  Sepolia akan tercatat otomatis di sini.
                </p>
              </div>
            ) : (
              <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    ON-CHAIN PURCHASE HISTORY
                  </p>
                  <span className="text-xs font-mono tabular-nums px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white">
                    {purchaseHistory.length}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-400">
                      <tr>
                        <th className="px-5 py-3">TOKEN ID</th>
                        <th className="px-5 py-3">EVENT &amp; SEAT</th>
                        <th className="px-5 py-3">PRICE</th>
                        <th className="px-5 py-3">BLOCK #</th>
                        <th className="px-5 py-3">BLOCK HASH</th>
                        <th className="px-5 py-3 text-right">TX PROOF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-xs">
                      {purchaseHistory.map((item) => {
                        const price = formatIdrWithEth(item.priceIdr);
                        const isCopied = copiedHash === item.blockHash;
                        return (
                          <tr key={item.ticketId}>
                            <td className="px-5 py-4 font-mono font-semibold text-white tabular-nums">
                              #{String(item.ticketId).padStart(4, "0")}
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-white">
                                {item.eventName}
                              </p>
                              <p className="text-neutral-400 font-mono text-[11px] mt-0.5">
                                {item.tierName} • {item.seatNumber}
                              </p>
                            </td>
                            <td className="px-5 py-4 font-mono text-white tabular-nums">
                              {price.idr}
                            </td>
                            <td className="px-5 py-4 font-mono text-neutral-300 tabular-nums">
                              {item.blockNumber ? `#${item.blockNumber}` : "-"}
                            </td>
                            <td className="px-5 py-4 font-mono">
                              <div className="inline-flex items-center gap-1.5">
                                <a
                                  href={etherscanBlockUrl(item.blockHash)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-400 hover:underline"
                                >
                                  {shortenAddress(item.blockHash, 8)}
                                </a>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        item.blockHash
                                      );
                                      setCopiedHash(item.blockHash);
                                      setTimeout(
                                        () => setCopiedHash(null),
                                        1800
                                      );
                                    } catch {
                                      // Ignore
                                    }
                                  }}
                                  className="text-neutral-400 hover:text-white p-0.5 rounded"
                                  aria-label={`Salin Block Hash tiket ${item.ticketId}`}
                                  title="Salin Block Hash"
                                >
                                  {isCopied ? (
                                    <Check
                                      className="w-3.5 h-3.5 text-emerald-400"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Copy
                                      className="w-3.5 h-3.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              </div>
                            </td>
                            <td className="px-5 py-4 text-right">
                              {item.txHash ? (
                                <a
                                  href={etherscanTxUrl(item.txHash)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-neutral-300 hover:text-white"
                                >
                                  Etherscan
                                  <ExternalLink
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </a>
                              ) : (
                                <span className="text-neutral-500">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : filter === "sold" ? (
            soldHistory.length === 0 ? (
              <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-2">
                <History
                  className="w-8 h-8 mx-auto text-neutral-400"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-white">
                  Belum Ada Tiket Terjual di Pasar Resale
                </h2>
                <p className="text-xs text-neutral-400">
                  Bukti penjualan otomatis muncul di sini ketika tiket resale
                  milikmu dibeli penonton lain.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {soldHistory.map((item) => {
                  const soldPrice = formatIdrWithEth(item.resalePriceIdr);
                  return (
                    <article
                      key={`${item.txHash}-${item.ticketId}`}
                      className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            SOLD RESALE
                          </span>
                          <span className="font-mono text-xs text-neutral-300">
                            #{String(item.ticketId).padStart(4, "0")}
                          </span>
                          {item.ticket && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded bg-white/5 border border-white/10 text-white">
                              <Armchair className="w-3 h-3" aria-hidden="true" />
                              {item.ticket.seatNumber}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-white">
                          {item.event?.name ||
                            (item.ticket
                              ? `Konser #${item.ticket.eventId}`
                              : `Tiket #${item.ticketId}`)}
                        </h3>
                        <p className="text-xs text-neutral-400">
                          {item.ticket ? `${item.ticket.tierName} • ` : ""}
                          Buyer:{" "}
                          <span className="font-mono text-white">
                            {shortenAddress(item.buyer, 6)}
                          </span>
                        </p>
                        {item.blockHash && (
                          <p className="text-xs font-mono text-emerald-400">
                            Block{" "}
                            {item.blockNumber ? `#${item.blockNumber} • ` : ""}
                            <a
                              href={etherscanBlockUrl(item.blockHash)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline"
                            >
                              {shortenAddress(item.blockHash, 10)}
                            </a>
                          </p>
                        )}
                      </div>

                      <div className="sm:text-right space-y-1.5 shrink-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                          Sold Price
                        </p>
                        <p className="text-base font-mono font-bold text-white tabular-nums">
                          {soldPrice.idr}
                        </p>
                        <a
                          href={etherscanTxUrl(item.txHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono text-neutral-400 hover:text-white"
                        >
                          View Transaction
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : filteredTickets.length === 0 ? (
            <div className="border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto space-y-3">
              <TicketIcon
                className="w-8 h-8 mx-auto text-neutral-400"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-white">
                Tidak Ada Tiket di Filter Ini
              </h2>
              <p className="text-xs text-neutral-400">
                Jelajahi jadwal konser dan pilih kursimu di denah 3D Stadion GBK.
              </p>
              <Link
                href="/"
                className="min-h-[42px] inline-flex items-center px-5 py-2.5 rounded-lg bg-white text-black text-xs font-medium hover:bg-neutral-200"
              >
                Browse Events
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTickets.map((info) => (
                <TicketCard
                  key={info.ticket.id}
                  info={info}
                  onShowQR={setQrInfo}
                  onOpenResale={setResaleInfo}
                  onCancelResale={handleCancelResale}
                  busyTicketId={busyTicketId}
                />
              ))}
            </div>
          )}
        </>
      )}

      <QRModal info={qrInfo} onClose={() => setQrInfo(null)} />
      <ResaleModal
        info={resaleInfo}
        onClose={() => setResaleInfo(null)}
        onSubmit={handleListResale}
        isSubmitting={busyTicketId !== null}
      />
    </div>
  );
}
