"use client";

import { useEffect, useRef, useState } from "react";
import { useWeb3 } from "@/context/Web3Context";
import { CONTRACT_ADDRESS, parseTicket } from "@/lib/contract";
import { mapSupabaseEvent } from "@/lib/eventMapper";
import { QRPayload, TicketWithEvent } from "@/lib/types";
import {
  etherscanBlockUrl,
  parseContractError,
  shortenAddress,
} from "@/lib/format";
import {
  Camera,
  Keyboard,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ScanLine,
  RefreshCw,
  Loader2,
} from "lucide-react";

type ValidationStatus =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "valid"; info: TicketWithEvent }
  | { kind: "used"; info: TicketWithEvent }
  | { kind: "warning"; title: string; detail: string; info?: TicketWithEvent }
  | { kind: "invalid"; title: string; detail: string; info?: TicketWithEvent };

interface ScanLogItem {
  id: string;
  time: string;
  eventName: string;
  ticketId: string;
  tierName: string;
  wallet: string;
  blockHash?: string;
  result: "CHECKED IN" | "DUPLICATE" | "INVALID";
}

export function QRScanner() {
  const { account, readContract, getWriteContract, addToast, updateToast } =
    useWeb3();

  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [manualId, setManualId] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [validation, setValidation] = useState<ValidationStatus>({ kind: "idle" });
  const [checkingIn, setCheckingIn] = useState(false);
  const [recentScans, setRecentScans] = useState<ScanLogItem[]>([]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const lastScannedRef = useRef<string>("");

  const pushScanLog = (entry: Omit<ScanLogItem, "id" | "time">) => {
    const time = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setRecentScans((prev) => [
      { ...entry, id: `${Date.now()}-${Math.random()}`, time },
      ...prev.slice(0, 19),
    ]);
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const verifyTicket = async (
    ticketId: number,
    qrOwner?: string,
    qrContract?: string
  ) => {
    if (!readContract) {
      setValidation({
        kind: "invalid",
        title: "Kontrak Belum Terkonfigurasi",
        detail: "Pastikan NEXT_PUBLIC_CONTRACT_ADDRESS sudah diisi.",
      });
      return;
    }

    if (
      qrContract &&
      CONTRACT_ADDRESS &&
      qrContract.toLowerCase() !== CONTRACT_ADDRESS.toLowerCase()
    ) {
      setValidation({
        kind: "invalid",
        title: "QR Code Tidak Valid / Bukan Tiket Resmi",
        detail: "Alamat Smart Contract pada QR tidak cocok dengan sistem ini.",
      });
      pushScanLog({
        eventName: "-",
        ticketId: `#${String(ticketId).padStart(4, "0")}`,
        tierName: "-",
        wallet: qrOwner ? shortenAddress(qrOwner) : "-",
        result: "INVALID",
      });
      return;
    }

    setValidation({ kind: "loading" });

    try {
      const rawTicket = await readContract.getTicket(ticketId);
      const ticket = parseTicket(rawTicket);

      let event = null;
      try {
        const res = await fetch(`/api/events/${ticket.eventId}`);
        if (res.ok) {
          const data = await res.json();
          event = mapSupabaseEvent(data.event);
        }
      } catch {
        // Optional event metadata
      }

      const info: TicketWithEvent = { ticket, event };
      const evName = event?.name || `Event #${ticket.eventId}`;

      if (qrOwner && qrOwner.toLowerCase() !== ticket.owner.toLowerCase()) {
        setValidation({
          kind: "invalid",
          title: "Pemilik Tiket Sudah Berubah (Indikasi Screenshot Lama)",
          detail: `Pemilik sah di blockchain saat ini adalah ${shortenAddress(ticket.owner)}, bukan ${shortenAddress(qrOwner)}.`,
          info,
        });
        pushScanLog({
          eventName: evName,
          ticketId: `#${String(ticket.id).padStart(4, "0")}`,
          tierName: ticket.tierName,
          wallet: shortenAddress(qrOwner),
          result: "INVALID",
        });
        return;
      }

      if (ticket.isUsed) {
        setValidation({ kind: "used", info });
        pushScanLog({
          eventName: evName,
          ticketId: `#${String(ticket.id).padStart(4, "0")}`,
          tierName: ticket.tierName,
          wallet: shortenAddress(ticket.owner),
          result: "DUPLICATE",
        });
        return;
      }

      if (ticket.isForSale) {
        setValidation({
          kind: "warning",
          title: "Tiket Masih Terdaftar di Pasar Resale",
          detail:
            "Pemilik harus membatalkan penjualan resale terlebih dahulu sebelum check-in.",
          info,
        });
        return;
      }

      if (account && ticket.organizer.toLowerCase() !== account.toLowerCase()) {
        setValidation({
          kind: "warning",
          title: "Wallet MetaMask Tidak Cocok dengan Panitia Konser",
          detail: `Wallet panitia terdaftar: ${shortenAddress(ticket.organizer)}. Pastikan memakai wallet panitia atau admin kontrak saat check-in.`,
          info,
        });
        return;
      }

      setValidation({ kind: "valid", info });
    } catch (err) {
      setValidation({
        kind: "invalid",
        title: "Tiket Tidak Ditemukan",
        detail: parseContractError(err),
      });
      pushScanLog({
        eventName: "-",
        ticketId: `#${String(ticketId).padStart(4, "0")}`,
        tierName: "-",
        wallet: "-",
        result: "INVALID",
      });
    }
  };

  const handleDecodedQR = (decodedText: string) => {
    if (decodedText === lastScannedRef.current) return;
    lastScannedRef.current = decodedText;

    try {
      const parsed = JSON.parse(decodedText) as Partial<QRPayload>;
      if (
        parsed.app !== "WEB3_TICKET_V1" ||
        typeof parsed.ticketId !== "number"
      ) {
        setValidation({
          kind: "invalid",
          title: "QR Code Tidak Valid / Bukan Tiket Resmi",
          detail: "Format payload QR tidak dikenali oleh sistem.",
        });
        return;
      }
      verifyTicket(parsed.ticketId, parsed.owner, parsed.contract);
    } catch {
      setValidation({
        kind: "invalid",
        title: "QR Code Tidak Valid / Bukan Tiket Resmi",
        detail: "Isi QR bukan format JSON tiket resmi.",
      });
    }
  };

  const startCamera = async () => {
    setCameraError("");
    lastScannedRef.current = "";
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      await stopCamera();
      const scanner = new Html5Qrcode("qr-reader-container");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => handleDecodedQR(decodedText),
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      setCameraError(
        `Tidak dapat mengakses kamera: ${parseContractError(err)}. Gunakan tab Manual Input jika perangkat tidak memiliki kamera.`
      );
    }
  };

  const handleManualVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const id = Number(manualId);
    if (!Number.isInteger(id) || id <= 0) {
      setValidation({
        kind: "invalid",
        title: "Token ID Tidak Valid",
        detail: "Masukkan angka Token ID yang valid (contoh: 1).",
      });
      return;
    }
    verifyTicket(id);
  };

  const handleCheckIn = async (info: TicketWithEvent) => {
    setCheckingIn(true);
    const toastId = addToast({
      type: "loading",
      title: "Menunggu Konfirmasi MetaMask...",
      description: `Mencatat check-in untuk Token #${info.ticket.id} di Sepolia.`,
    });
    try {
      const contract = await getWriteContract();
      const tx = await contract.checkInTicket(info.ticket.id);
      updateToast(toastId, {
        title: "Memproses Check-In di Blockchain...",
        txHash: tx.hash,
      });
      const receipt = await tx.wait();
      const blockHash = String(receipt?.blockHash || "");
      const blockNumber = Number(receipt?.blockNumber || 0);

      updateToast(toastId, {
        type: "success",
        title: "Check-In Berhasil",
        description: `Tiket #${info.ticket.id} resmi ditandai sudah terpakai.`,
        txHash: tx.hash,
        blockHash,
        blockNumber,
      });
      pushScanLog({
        eventName: info.event?.name || `Event #${info.ticket.eventId}`,
        ticketId: `#${String(info.ticket.id).padStart(4, "0")}`,
        tierName: info.ticket.tierName,
        wallet: shortenAddress(info.ticket.owner),
        blockHash: blockHash || undefined,
        result: "CHECKED IN",
      });
      await verifyTicket(info.ticket.id);
    } catch (err) {
      updateToast(toastId, {
        type: "error",
        title: "Check-In Gagal",
        description: parseContractError(err),
      });
    } finally {
      setCheckingIn(false);
    }
  };

  const resetScanner = () => {
    lastScannedRef.current = "";
    setManualId("");
    setValidation({ kind: "idle" });
  };

  return (
    <div className="space-y-8">
      {/* Main Split Verification Workspace (5:7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (5): Scanner & Input Console */}
        <div className="lg:col-span-5 bg-[#0A0A0A] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="bg-black border border-white/10 p-1 rounded-lg grid grid-cols-2">
            <button
              type="button"
              onClick={() => setMode("camera")}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-colors ${
                mode === "camera"
                  ? "bg-white text-black"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              QR Camera Scan
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode("manual");
              }}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 py-2 rounded-md text-xs font-medium transition-colors ${
                mode === "manual"
                  ? "bg-white text-black"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
              Manual Input
            </button>
          </div>

          {mode === "camera" ? (
            <div className="space-y-4">
              <div className="relative aspect-square w-full rounded-xl bg-black border border-white/10 overflow-hidden">
                {/* Empty container dedicated to html5-qrcode */}
                <div id="qr-reader-container" className="w-full h-full" />

                {/* Minimalist White Corner Brackets */}
                <div className="pointer-events-none absolute inset-6">
                  <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white/70" />
                  <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white/70" />
                  <span className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-white/70" />
                  <span className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-white/70" />
                </div>

                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-neutral-400 text-xs bg-black">
                    <ScanLine
                      className="w-10 h-10 mb-3 text-neutral-400"
                      aria-hidden="true"
                    />
                    <p>Klik Start Camera untuk memindai QR Code penonton.</p>
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                  {cameraError}
                </p>
              )}

              <div className="flex gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex-1 min-h-[44px] py-2.5 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
                  >
                    Start Camera
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={resetScanner}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Scan Next
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[44px] py-2.5 px-4 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium hover:bg-red-500/20"
                    >
                      Stop Camera
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleManualVerify} className="space-y-4 pt-2">
              <div>
                <label
                  htmlFor="manual-ticket-id"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-2"
                >
                  Token ID (On-Chain)
                </label>
                <input
                  id="manual-ticket-id"
                  type="number"
                  min={1}
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value)}
                  placeholder="Contoh: 1"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-black border border-white/15 focus:border-white/40 text-sm font-mono text-white"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white text-black text-xs font-semibold hover:bg-neutral-200 transition-colors"
              >
                Verify Ticket
              </button>
            </form>
          )}
        </div>

        {/* Right Column (7): Verification Result Panel (4 States) */}
        <div
          className={`lg:col-span-7 rounded-2xl p-6 flex flex-col justify-between min-h-[420px] border transition-colors ${
            validation.kind === "valid"
              ? "bg-emerald-500/[0.03] border-emerald-500/40"
              : validation.kind === "used" || validation.kind === "warning"
                ? "bg-amber-500/[0.03] border-amber-500/40"
                : validation.kind === "invalid"
                  ? "bg-red-500/[0.03] border-red-500/40"
                  : "bg-[#0A0A0A] border-white/10"
          }`}
        >
          {validation.kind === "idle" && (
            <div className="my-auto text-center py-12 space-y-2">
              <ScanLine
                className="w-10 h-10 mx-auto text-neutral-400"
                aria-hidden="true"
              />
              <h3 className="text-lg font-bold text-white">Ready to Scan</h3>
              <p className="text-xs text-neutral-400 max-w-sm mx-auto">
                Pindai QR Entry Pass milik penonton atau masukkan Token ID
                secara manual untuk verifikasi on-chain.
              </p>
            </div>
          )}

          {validation.kind === "loading" && (
            <div className="my-auto text-center py-12 space-y-3">
              <Loader2
                className="w-8 h-8 mx-auto text-white animate-spin"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-white">
                Verifying On-Chain Ownership...
              </p>
            </div>
          )}

          {validation.kind === "valid" && (
            <>
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <CheckCircle2
                    className="w-7 h-7 text-emerald-500 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      ON-CHAIN VERIFIED
                    </p>
                    <h3 className="text-lg font-bold text-white">
                      VALID TICKET: READY FOR ENTRY
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-black/70 border border-white/10 rounded-xl p-4 text-xs">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                      Event
                    </p>
                    <p className="text-sm font-semibold text-white mt-0.5">
                      {validation.info.event?.name ||
                        `Event #${validation.info.ticket.eventId}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                      Tier &amp; Seat
                    </p>
                    <p className="text-sm font-mono font-semibold text-white mt-0.5">
                      {validation.info.ticket.tierName} ({validation.info.ticket.seatNumber})
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                      Token ID
                    </p>
                    <p className="text-sm font-mono text-white mt-0.5 tabular-nums">
                      #{String(validation.info.ticket.id).padStart(4, "0")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                      Owner Address
                    </p>
                    <p className="text-sm font-mono text-white mt-0.5">
                      {shortenAddress(validation.info.ticket.owner, 6)}
                    </p>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t border-white/10 flex items-center justify-between">
                    <span className="text-neutral-400">On-Chain Status</span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Unused
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={checkingIn}
                onClick={() => handleCheckIn(validation.info)}
                className="mt-6 w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-white text-black font-semibold text-sm hover:bg-neutral-200 disabled:opacity-50 transition-colors"
              >
                {checkingIn && (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                )}
                {checkingIn
                  ? "Confirming On-Chain..."
                  : "Confirm Check-In (Mark as Used)"}
              </button>
            </>
          )}

          {validation.kind === "used" && (
            <>
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  <AlertTriangle
                    className="w-7 h-7 text-amber-500 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                      DUPLICATE SCAN DETECTED
                    </p>
                    <h3 className="text-lg font-bold text-white">
                      ALREADY CHECKED IN
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 bg-black/70 border border-white/10 rounded-xl p-4 text-xs font-mono">
                  <div>
                    <p className="text-[10px] uppercase text-neutral-400">
                      Token ID
                    </p>
                    <p className="text-white mt-0.5 tabular-nums">
                      #{String(validation.info.ticket.id).padStart(4, "0")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-neutral-400">
                      Seat
                    </p>
                    <p className="text-white mt-0.5">
                      {validation.info.ticket.seatNumber}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[10px] uppercase text-neutral-400">
                      Owner Wallet
                    </p>
                    <p className="text-white mt-0.5">
                      {shortenAddress(validation.info.ticket.owner, 6)}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={resetScanner}
                className="mt-6 w-full min-h-[44px] py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10"
              >
                Scan Next Ticket
              </button>
            </>
          )}

          {validation.kind === "warning" && (
            <>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    className="w-7 h-7 text-amber-500 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {validation.title}
                    </h3>
                    <p className="text-xs text-neutral-300 mt-1">
                      {validation.detail}
                    </p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetScanner}
                className="mt-6 w-full min-h-[44px] py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10"
              >
                Scan Next Ticket
              </button>
            </>
          )}

          {validation.kind === "invalid" && (
            <>
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <XCircle
                    className="w-7 h-7 text-red-500 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-red-400">
                      VERIFICATION FAILED
                    </p>
                    <h3 className="text-lg font-bold text-white">
                      INVALID TICKET
                    </h3>
                    <p className="text-xs text-neutral-300 mt-1">
                      {validation.title}: {validation.detail}
                    </p>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetScanner}
                className="mt-6 w-full min-h-[44px] py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-medium hover:bg-white/10"
              >
                Scan Next Ticket
              </button>
            </>
          )}
        </div>
      </div>

      {/* Recent Gate Scans Log (UI.md Section 5C) */}
      <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            RECENT SCANS
          </p>
          <span className="text-xs font-mono tabular-nums px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-white">
            {recentScans.length}
          </span>
        </div>

        {recentScans.length === 0 ? (
          <p className="px-6 py-8 text-xs text-neutral-400 text-center">
            Belum ada riwayat pemindaian pada sesi ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-6 py-3">TIME</th>
                  <th className="px-6 py-3">EVENT</th>
                  <th className="px-6 py-3">TOKEN ID</th>
                  <th className="px-6 py-3">TIER</th>
                  <th className="px-6 py-3">ATTENDEE WALLET</th>
                  <th className="px-6 py-3">BLOCK HASH</th>
                  <th className="px-6 py-3 text-right">RESULT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {recentScans.map((row) => (
                  <tr key={row.id}>
                    <td className="px-6 py-3.5 font-mono text-neutral-300 tabular-nums">
                      {row.time}
                    </td>
                    <td className="px-6 py-3.5 text-white font-medium">
                      {row.eventName}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-white tabular-nums">
                      {row.ticketId}
                    </td>
                    <td className="px-6 py-3.5 text-neutral-300">
                      {row.tierName}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-neutral-300">
                      {row.wallet}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-emerald-400">
                      {row.blockHash ? (
                        <a
                          href={etherscanBlockUrl(row.blockHash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline"
                        >
                          {shortenAddress(row.blockHash, 6)}
                        </a>
                      ) : (
                        <span className="text-neutral-500">-</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                          row.result === "CHECKED IN"
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                            : row.result === "DUPLICATE"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              : "bg-red-500/10 text-red-400 border-red-500/30"
                        }`}
                      >
                        {row.result}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
