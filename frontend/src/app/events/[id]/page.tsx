"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useWeb3 } from "@/context/Web3Context";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import {
  BuyVoucherResponse,
  ConcertEvent,
  PurchaseReceipt,
  StadiumZoneCode,
  TicketTier,
} from "@/lib/types";
import { CONTRACT_ADDRESS } from "@/lib/contract";
import { formatIdrWithEth } from "@/lib/currency";
import { parseContractError, shortenAddress } from "@/lib/format";
import { SeatPoint, STADIUM_SEATS } from "@/lib/stadiumLayout";
import { Stadium3DViewer } from "@/components/stadium/Stadium3DViewer";
import { PurchaseReceiptModal } from "@/components/PurchaseReceiptModal";
import {
  ArrowLeft,
  Calendar,
  MapPin,
  ShieldCheck,
  Armchair,
  Users,
  Wallet,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

export default function EventDetailPage() {
  const params = useParams();
  const eventId = Number(params?.id);

  const {
    account,
    isSepolia,
    readContract,
    getWriteContract,
    connectWallet,
    switchToSepolia,
    addToast,
    updateToast,
  } = useWeb3();

  const [event, setEvent] = useState<ConcertEvent | null>(null);
  const [tiers, setTiers] = useState<TicketTier[]>([]);
  const [takenSeats, setTakenSeats] = useState<Set<string>>(new Set());
  const [walletQuotaUsed, setWalletQuotaUsed] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);

  const [selectedTier, setSelectedTier] = useState<TicketTier | null>(null);
  const [selectedSeat, setSelectedSeat] = useState<SeatPoint | null>(null);
  const [purchaseReceipt, setPurchaseReceipt] =
    useState<PurchaseReceipt | null>(null);

  const loadDetail = useCallback(async () => {
    if (!eventId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}`);
      if (!res.ok) {
        setEvent(null);
        return;
      }
      const data = await res.json();
      const ev = mapSupabaseEvent(data.event, 0n);
      let loadedTiers = ev.tiers || [];

      if (readContract) {
        try {
          const [rawTaken, counts, quota] = await Promise.all([
            readContract.getTakenSeats(eventId),
            loadedTiers.length > 0
              ? readContract.getTierSoldCounts(
                  eventId,
                  loadedTiers.map((t) => t.id)
                )
              : Promise.resolve([]),
            account
              ? readContract.walletEventTicketCount(eventId, account)
              : Promise.resolve(0),
          ]);
          setTakenSeats(new Set<string>(rawTaken.map(String)));
          loadedTiers = loadedTiers.map((t, idx) => ({
            ...t,
            sold: Number(counts[idx] ?? 0),
          }));
          setWalletQuotaUsed(Number(quota));
        } catch {
          // Keep Supabase data
        }
      }

      setEvent(ev);
      setTiers(loadedTiers);
    } catch {
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [account, eventId, readContract]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const tiersByZone = useMemo(() => {
    const map: Partial<Record<StadiumZoneCode, TicketTier>> = {};
    tiers.forEach((t) => {
      map[t.zoneCode] = t;
    });
    return map;
  }, [tiers]);

  const availableSeatsForSelectedTier = useMemo(() => {
    if (!selectedTier || selectedTier.isStanding) return [];
    return STADIUM_SEATS.filter(
      (s) => s.zoneCode === selectedTier.zoneCode && !takenSeats.has(s.id)
    );
  }, [selectedTier, takenSeats]);

  const handleSelectSeat = (seat: SeatPoint, tier: TicketTier) => {
    setSelectedTier(tier);
    setSelectedSeat(seat);
  };

  const handleSelectFestival = (tier: TicketTier) => {
    setSelectedTier(tier);
    setSelectedSeat(null);
  };

  const handleSelectTierFromList = (tier: TicketTier) => {
    setSelectedTier(tier);
    if (tier.isStanding) {
      setSelectedSeat(null);
    } else if (selectedSeat && selectedSeat.zoneCode !== tier.zoneCode) {
      setSelectedSeat(null);
    }
  };

  const handleBuyTicket = async () => {
    if (!selectedTier || !account) return;
    if (!selectedTier.isStanding && !selectedSeat) {
      addToast({
        type: "error",
        title: "Pilih Kursi Terlebih Dahulu",
        description:
          "Klik kursi di denah 3D Stadion GBK atau pilih lewat daftar kursi cepat.",
      });
      return;
    }

    setBuying(true);
    const seatLabel = selectedTier.isStanding
      ? ""
      : (selectedSeat?.id ?? "");

    const toastId = addToast({
      type: "loading",
      title: "Memverifikasi Voucher Pembelian...",
      description: "Memvalidasi ketersediaan konser & harga resmi di server.",
    });

    try {
      const authRes = await fetch("/api/tickets/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          tierId: selectedTier.id,
          buyer: account,
          seatNumber: seatLabel,
        }),
      });
      const authData = await authRes.json();
      if (!authRes.ok) {
        throw new Error(authData.error || "Gagal mendapatkan otorisasi pembelian.");
      }

      const { voucher, signature } = authData as BuyVoucherResponse;

      updateToast(toastId, {
        title: "Menunggu Konfirmasi MetaMask...",
        description: selectedTier.isStanding
          ? `Mencetak tiket ${selectedTier.tierName} (Standing), 0 ETH + gas fee.`
          : `Mencetak kursi ${seatLabel} (${selectedTier.tierName}), 0 ETH + gas fee.`,
      });

      const contract = await getWriteContract();
      const tx = await contract.buyTicket(
        {
          eventId: BigInt(voucher.eventId),
          tierId: BigInt(voucher.tierId),
          tierName: voucher.tierName,
          zoneCode: voucher.zoneCode,
          isStanding: voucher.isStanding,
          seatNumber: voucher.seatNumber,
          priceIdr: BigInt(voucher.priceIdr),
          maxSupply: BigInt(voucher.maxSupply),
          organizer: voucher.organizer,
          deadline: BigInt(voucher.deadline),
        },
        signature
      );

      updateToast(toastId, {
        title: "Memproses di Ethereum Sepolia...",
        description: "Menunggu konfirmasi blok untuk mencetak e-ticket.",
        txHash: tx.hash,
      });

      const receipt = await tx.wait();
      const blockHash = String(receipt?.blockHash || "");
      const blockNumber = Number(receipt?.blockNumber || 0);

      // Simpan cache blockHash lokal agar langsung tampil di /my-tickets
      try {
        const storageKey = `ticket_mint_blocks_${CONTRACT_ADDRESS.toLowerCase()}`;
        const existing = JSON.parse(localStorage.getItem(storageKey) || "{}");
        // Parse TicketPurchased log jika ada untuk mendapatkan ticketId
        let mintedTicketId: number | null = null;
        if (receipt?.logs) {
          for (const log of receipt.logs) {
            try {
              const parsed = contract.interface.parseLog(log);
              if (parsed?.name === "TicketPurchased") {
                mintedTicketId = Number(parsed.args[0]);
                break;
              }
            } catch {
              // Skip non-matching logs
            }
          }
        }
        if (mintedTicketId) {
          existing[String(mintedTicketId)] = {
            ticketId: mintedTicketId,
            eventId,
            tierName: selectedTier.tierName,
            seatNumber: selectedTier.isStanding ? "Festival Standing" : seatLabel,
            priceIdr: selectedTier.priceIdr.toString(),
            buyer: account.toLowerCase(),
            blockHash,
            blockNumber,
            txHash: tx.hash,
          };
          localStorage.setItem(storageKey, JSON.stringify(existing));
        }
      } catch {
        // Ignore storage error
      }

      updateToast(toastId, {
        type: "success",
        title: "Tiket Berhasil Dibeli",
        description: selectedTier.isStanding
          ? `Tiket ${selectedTier.tierName} (Standing) sudah masuk ke My Tickets.`
          : `Kursi ${seatLabel} resmi menjadi milikmu di blockchain.`,
        txHash: tx.hash,
        blockHash,
        blockNumber,
      });

      setPurchaseReceipt({
        eventName: event?.name || `Konser #${eventId}`,
        tierName: selectedTier.tierName,
        seatLabel: selectedTier.isStanding ? "Festival Standing" : seatLabel,
        priceIdr: selectedTier.priceIdr,
        txHash: tx.hash,
        blockHash,
        blockNumber,
      });
      setSelectedSeat(null);
      await loadDetail();
    } catch (err) {
      updateToast(toastId, {
        type: "error",
        title: "Pembelian Gagal",
        description: parseContractError(err),
      });
    } finally {
      setBuying(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-96 rounded-2xl bg-[#0A0A0A] border border-white/10" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-bold text-white">
          Konser Tidak Ditemukan
        </h1>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Kembali ke Events
        </Link>
      </div>
    );
  }

  const quotaFull = walletQuotaUsed >= 2;
  const selectedZoneCode = selectedTier ? selectedTier.zoneCode : null;
  const selectedPrice = selectedTier
    ? formatIdrWithEth(selectedTier.priceIdr)
    : null;

  const canBuy =
    Boolean(account) &&
    isSepolia &&
    event.isActive &&
    !quotaFull &&
    Boolean(selectedTier) &&
    (selectedTier ? selectedTier.sold < selectedTier.maxSupply : false) &&
    (selectedTier?.isStanding || Boolean(selectedSeat));

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Events
      </Link>

      {/* Event Header Card */}
      <div className="bg-[#0A0A0A] rounded-2xl border border-white/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-4 aspect-[16/10] lg:aspect-auto bg-black relative">
          {event.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={event.imageUrl}
              alt={`Poster konser ${event.name}`}
              width={640}
              height={400}
              fetchPriority="high"
              className="w-full h-full object-cover"
            />
          )}
        </div>
        <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/5 border border-white/10 text-white">
                {event.category}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/5 border border-white/10 text-white">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    event.isActive ? "bg-emerald-500" : "bg-red-500"
                  }`}
                />
                {event.isActive ? "Open" : "Closed"}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-2">
              {event.name}
            </h1>
            {event.description && (
              <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
                {event.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="flex flex-wrap gap-4 text-xs text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4" aria-hidden="true" />
                {event.date}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4" aria-hidden="true" />
                {event.venue}
              </span>
              <span className="font-mono">
                Organizer:{" "}
                {event.organizerName || shortenAddress(event.organizerWallet)}
              </span>
            </div>

            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border tabular-nums ${
                quotaFull
                  ? "bg-red-500/10 text-red-400 border-red-500/30"
                  : "bg-white/5 text-white border-white/10"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Quota: {walletQuotaUsed} / 2
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column 3D Stadium + Order Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <Stadium3DViewer
            eventTitle={event.name}
            tiersByZone={tiersByZone}
            takenSeats={takenSeats}
            selectedZone={selectedZoneCode}
            selectedSeatId={selectedSeat?.id ?? null}
            onSelectSeat={handleSelectSeat}
            onSelectFestival={handleSelectFestival}
          />
        </div>

        <div className="lg:col-span-4 space-y-4">
          {/* Tier Selector */}
          <div className="bg-[#0A0A0A] rounded-2xl border border-white/10 p-5 space-y-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              TICKET TIERS &amp; ZONES
            </h2>

            {tiers.length === 0 ? (
              <p className="text-xs text-neutral-400">
                Panitia belum menambahkan kategori tiket untuk konser ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {tiers.map((tier) => {
                  const remaining = Math.max(0, tier.maxSupply - tier.sold);
                  const pct =
                    tier.maxSupply > 0
                      ? Math.round((tier.sold / tier.maxSupply) * 100)
                      : 100;
                  const price = formatIdrWithEth(tier.priceIdr);
                  const isSelected = selectedTier?.id === tier.id;

                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => handleSelectTierFromList(tier)}
                      disabled={remaining === 0}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                        isSelected
                          ? "border-white bg-white/[0.06]"
                          : "border-white/10 hover:border-white/25 bg-black"
                      } disabled:opacity-40`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-white">
                              {tier.tierName}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-neutral-200">
                              {tier.zoneCode}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5 flex items-center gap-1">
                            {tier.isStanding ? (
                              <>
                                <Users className="w-3 h-3" aria-hidden="true" />
                                Standing (Auto queue)
                              </>
                            ) : (
                              <>
                                <Armchair className="w-3 h-3" aria-hidden="true" />
                                Seated 3D
                              </>
                            )}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-sm font-mono font-semibold text-white tabular-nums">
                            {price.idr}
                          </p>
                          <p className="text-[10px] font-mono text-neutral-400 tabular-nums">
                            {price.ethEstimate}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5">
                        <div className="h-1 rounded-full bg-neutral-800 overflow-hidden">
                          <div
                            className="h-full bg-white rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-1 tabular-nums">
                          {remaining} of {tier.maxSupply} left
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick Seat Picker */}
            {selectedTier && !selectedTier.isStanding && (
              <div className="pt-3 border-t border-white/10">
                <label
                  htmlFor="quick-seat-select"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5"
                >
                  Quick Seat Select ({selectedTier.zoneCode})
                </label>
                <select
                  id="quick-seat-select"
                  value={selectedSeat?.id ?? ""}
                  onChange={(e) => {
                    const seat = availableSeatsForSelectedTier.find(
                      (s) => s.id === e.target.value
                    );
                    setSelectedSeat(seat ?? null);
                  }}
                  className="w-full px-3 py-2.5 rounded-lg bg-black border border-white/15 text-xs font-mono text-white"
                >
                  <option value="">
                    Pilih kursi ({availableSeatsForSelectedTier.length} tersedia)
                  </option>
                  {availableSeatsForSelectedTier.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} ({s.section})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Order Summary Stub */}
          <div className="bg-[#0A0A0A] rounded-2xl border border-white/10 overflow-hidden">
            <div className="p-5 space-y-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                ORDER SUMMARY
              </h3>

              {selectedTier ? (
                <div className="rounded-xl bg-black border border-white/10 p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Tier</span>
                    <span className="font-semibold text-white">
                      {selectedTier.tierName}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-neutral-400">Seat</span>
                    {selectedTier.isStanding ? (
                      <span className="font-mono text-white">
                        Standing (Auto)
                      </span>
                    ) : selectedSeat ? (
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {selectedSeat.id}
                      </span>
                    ) : (
                      <span className="text-amber-400">
                        Pilih kursi {selectedTier.zoneCode}
                      </span>
                    )}
                  </div>
                  {selectedPrice && (
                    <div className="pt-2 border-t border-white/10 flex justify-between items-baseline">
                      <span className="text-neutral-400">Price</span>
                      <div className="text-right">
                        <p className="text-base font-mono font-bold text-white tabular-nums">
                          {selectedPrice.idr}
                        </p>
                        <p className="text-[10px] font-mono text-neutral-400 tabular-nums">
                          {selectedPrice.ethEstimate}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-neutral-400">
                  Klik kursi atau area Festival pada stadion 3D di sebelah kiri.
                </p>
              )}

              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Mode Testnet: nilai transaksi{" "}
                <span className="text-white font-mono">0 ETH</span>, wallet
                hanya membayar gas fee SepoliaETH.
              </p>

              {quotaFull && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 flex items-start gap-2 text-xs text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Batas maksimal 2 tiket per wallet untuk konser ini telah
                    tercapai.
                  </span>
                </div>
              )}
            </div>

            <div className="ticket-stub-divider p-5">
              {!account ? (
                <button
                  type="button"
                  onClick={connectWallet}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 transition-colors"
                >
                  <Wallet className="w-4 h-4" aria-hidden="true" />
                  Connect Wallet to Buy
                </button>
              ) : !isSepolia ? (
                <button
                  type="button"
                  onClick={switchToSepolia}
                  className="w-full min-h-[46px] py-3 px-4 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200"
                >
                  Switch to Ethereum Sepolia
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canBuy || buying}
                  onClick={handleBuyTicket}
                  className="w-full min-h-[46px] py-3 px-4 rounded-lg bg-white text-black text-sm font-semibold hover:bg-neutral-200 disabled:opacity-40 transition-colors"
                >
                  {buying ? "Processing..." : "Buy Ticket (Gas Fee Only)"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <PurchaseReceiptModal
        receipt={purchaseReceipt}
        onClose={() => setPurchaseReceipt(null)}
      />
    </div>
  );
}
