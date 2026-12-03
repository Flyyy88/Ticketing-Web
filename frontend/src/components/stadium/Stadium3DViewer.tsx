"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  getFestivalViewCamera,
  getSeatViewCamera,
  OVERVIEW_CAMERA,
  SeatPoint,
  STADIUM_SEATS,
  ZONE_META,
} from "@/lib/stadiumLayout";
import { StadiumZoneCode, TicketTier } from "@/lib/types";
import { formatIdr } from "@/lib/currency";
import type { CameraTargetState } from "./StadiumScene";
import { Eye, RotateCcw, Box, ArrowLeft } from "lucide-react";

const StadiumScene = dynamic(() => import("./StadiumScene"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex flex-col items-center justify-center bg-black text-neutral-400 gap-2">
      <Box className="w-8 h-8 text-white" aria-hidden="true" />
      <p className="text-xs font-medium">
        Memuat Stadion 3D Gelora Bung Karno...
      </p>
    </div>
  ),
});

interface Stadium3DViewerProps {
  eventTitle?: string;
  tiersByZone: Partial<Record<StadiumZoneCode, TicketTier>>;
  takenSeats: Set<string>;
  selectedZone: StadiumZoneCode | null;
  selectedSeatId: string | null;
  onSelectSeat: (seat: SeatPoint, tier: TicketTier) => void;
  onSelectFestival: (tier: TicketTier) => void;
}

export function Stadium3DViewer({
  eventTitle,
  tiersByZone,
  takenSeats,
  selectedZone,
  selectedSeatId,
  onSelectSeat,
  onSelectFestival,
}: Stadium3DViewerProps) {
  const [cameraGoal, setCameraGoal] = useState<CameraTargetState>({
    pos: OVERVIEW_CAMERA.pos,
    target: OVERVIEW_CAMERA.target,
    fov: 46,
    isSeatView: false,
    key: 0,
  });
  const [hoveredSeat, setHoveredSeat] = useState<SeatPoint | null>(null);
  const [hoveredFestival, setHoveredFestival] = useState(false);

  const moveCamera = (
    pos: [number, number, number],
    target: [number, number, number],
    fov = 46,
    isSeatView = false
  ) => {
    setCameraGoal((prev) => ({
      pos,
      target,
      fov,
      isSeatView,
      key: prev.key + 1,
    }));
  };

  const handleViewFromSeat = () => {
    if (selectedSeatId) {
      const seat = STADIUM_SEATS.find((s) => s.id === selectedSeatId);
      if (seat) {
        const view = getSeatViewCamera(seat.position);
        moveCamera(view.pos, view.target, 58, true);
        return;
      }
    }
    if (selectedZone === "FESTIVAL") {
      const view = getFestivalViewCamera();
      moveCamera(view.pos, view.target, 58, true);
    }
  };

  const canPreviewStage = Boolean(selectedSeatId || selectedZone === "FESTIVAL");
  const hoveredTier = hoveredSeat ? tiersByZone[hoveredSeat.zoneCode] : undefined;
  const festTier = tiersByZone.FESTIVAL;

  return (
    <div className="bg-black rounded-2xl border border-white/10 overflow-hidden flex flex-col">
      {/* Top HUD: Monochrome Camera Presets */}
      <div className="px-4 py-3 bg-[#0A0A0A] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() =>
              moveCamera(OVERVIEW_CAMERA.pos, OVERVIEW_CAMERA.target, 46, false)
            }
            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            Overview GBK
          </button>
          {(["VIP", "FESTIVAL", "CAT1", "CAT2"] as StadiumZoneCode[]).map(
            (zone) => {
              const hasTier = Boolean(tiersByZone[zone]);
              const meta = ZONE_META[zone];
              return (
                <button
                  key={zone}
                  type="button"
                  onClick={() =>
                    moveCamera(meta.cameraPos, meta.cameraTarget, 46, false)
                  }
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors border ${
                    selectedZone === zone
                      ? "bg-white text-black border-white"
                      : hasTier
                        ? "bg-white/5 text-white border-white/10 hover:bg-white/10"
                        : "bg-black text-neutral-500 border-white/5"
                  }`}
                >
                  {zone}
                </button>
              );
            }
          )}
        </div>

        {canPreviewStage && (
          <button
            type="button"
            onClick={
              cameraGoal.isSeatView
                ? () =>
                    moveCamera(
                      OVERVIEW_CAMERA.pos,
                      OVERVIEW_CAMERA.target,
                      46,
                      false
                    )
                : handleViewFromSeat
            }
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
              cameraGoal.isSeatView
                ? "bg-white/10 text-white border border-white/15 hover:bg-white/15"
                : "bg-white text-black hover:bg-neutral-200"
            }`}
          >
            {cameraGoal.isSeatView ? (
              <>
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Kembali ke Stadion
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Intip View ke Panggung
              </>
            )}
          </button>
        )}
      </div>

      {/* 3D Canvas + React HUD Overlays */}
      <div className="relative w-full h-[440px] sm:h-[540px]">
        <StadiumScene
          eventTitle={eventTitle}
          tiersByZone={tiersByZone}
          takenSeats={takenSeats}
          selectedZone={selectedZone}
          selectedSeatId={selectedSeatId}
          cameraGoal={cameraGoal}
          onSelectSeat={onSelectSeat}
          onSelectFestival={onSelectFestival}
          onHoverSeat={setHoveredSeat}
          onHoverFestival={setHoveredFestival}
        />

        <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5">
          {cameraGoal.isSeatView ? (
            <div className="px-3 py-1.5 rounded-lg bg-black/90 border border-emerald-500/40 text-white text-xs font-medium">
              View dari{" "}
              <span className="font-mono font-semibold text-emerald-400">
                {selectedSeatId || "Festival Standing"}
              </span>{" "}
              menghadap Main Stage
            </div>
          ) : (
            <div className="px-2.5 py-1 rounded-lg bg-black/80 border border-white/10 text-[11px] text-neutral-300">
              Seret putar 360° • Scroll zoom • Klik kursi atau area Festival
            </div>
          )}
        </div>

        {/* Hover Tooltip HUD */}
        {hoveredSeat && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-3.5 py-2.5 rounded-xl bg-[#0A0A0A]/95 border border-white/15 text-white shadow-2xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-white">
                {hoveredSeat.id}
              </span>
              <span className="text-[11px] text-neutral-400">
                ({hoveredSeat.section})
              </span>
            </div>
            {takenSeats.has(hoveredSeat.id) ? (
              <p className="text-[11px] font-semibold text-red-400 mt-0.5">
                Sold Out
              </p>
            ) : hoveredTier ? (
              <p className="text-xs font-mono text-emerald-400 mt-0.5 tabular-nums">
                {hoveredTier.tierName}: {formatIdr(hoveredTier.priceIdr)}
              </p>
            ) : (
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Zona belum dibuka oleh Panitia
              </p>
            )}
          </div>
        )}

        {!hoveredSeat && hoveredFestival && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-3.5 py-2.5 rounded-xl bg-[#0A0A0A]/95 border border-white/15 text-white shadow-2xl">
            <p className="text-xs font-bold text-white">
              FESTIVAL (STANDING AREA)
            </p>
            {festTier ? (
              <p className="text-xs font-mono text-emerald-400 mt-0.5 tabular-nums">
                {formatIdr(festTier.priceIdr)} (
                {Math.max(0, festTier.maxSupply - festTier.sold)} tersisa)
              </p>
            ) : (
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Zona belum dibuka oleh Panitia
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Legend */}
      <div className="px-4 py-2.5 bg-[#0A0A0A] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-neutral-400">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
            VIP (40)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-cyan-500" />
            Festival (Standing)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
            CAT 1 (72)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" />
            CAT 2 (96)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            Dipilih
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-neutral-600" />
            Terjual
          </span>
        </div>
        <span className="font-mono text-neutral-400 tabular-nums">
          208 Seats + Standing
        </span>
      </div>
    </div>
  );
}
