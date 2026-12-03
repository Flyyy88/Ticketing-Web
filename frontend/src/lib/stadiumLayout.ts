import { StadiumZoneCode } from "./types";

export interface SeatPoint {
  id: string;
  zoneCode: Exclude<StadiumZoneCode, "FESTIVAL">;
  section: string;
  row: string;
  col: number;
  position: [number, number, number];
  rotationY: number;
}

export interface ZoneMeta {
  code: StadiumZoneCode;
  label: string;
  subtitle: string;
  isStanding: boolean;
  color: string;
  hoverColor: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const STAGE_CENTER: [number, number, number] = [0, 3.8, -13.5];

export const ZONE_META: Record<StadiumZoneCode, ZoneMeta> = {
  VIP: {
    code: "VIP",
    label: "VIP Floor (Seated)",
    subtitle: "Baris depan dekat panggung utama & catwalk",
    isStanding: false,
    color: "#6366f1",
    hoverColor: "#818cf8",
    cameraPos: [0, 11.5, 7.5],
    cameraTarget: [0, 1.5, -7.5],
  },
  FESTIVAL: {
    code: "FESTIVAL",
    label: "Festival (Standing)",
    subtitle: "Area berdiri tengah lapangan (nomor antrean otomatis)",
    isStanding: true,
    color: "#06b6d4",
    hoverColor: "#22d3ee",
    cameraPos: [0, 15.5, 17],
    cameraTarget: [0, 1.5, 2],
  },
  CAT1: {
    code: "CAT1",
    label: "CAT 1: Tribun Bawah",
    subtitle: "Tribun tingkat bawah mengelilingi arena (Barat, Utara, Timur)",
    isStanding: false,
    color: "#2563eb",
    hoverColor: "#60a5fa",
    cameraPos: [26, 17, 23],
    cameraTarget: [0, 3.2, 1],
  },
  CAT2: {
    code: "CAT2",
    label: "CAT 2: Tribun Atas",
    subtitle: "Tribun tingkat atas panorama penuh Stadion GBK",
    isStanding: false,
    color: "#0d9488",
    hoverColor: "#2dd4bf",
    cameraPos: [-32, 26, 28],
    cameraTarget: [0, 7.5, 1],
  },
};

export const OVERVIEW_CAMERA: {
  pos: [number, number, number];
  target: [number, number, number];
} = {
  pos: [0, 33, 44],
  target: [0, 2.5, -1.5],
};

/**
 * Menghasilkan koordinat 208 kursi 3D bergaya Stadion Utama Gelora Bung Karno (GBK)
 * dengan lorong sektor (aisles) dan orientasi menghadap tepat ke Main Stage.
 */
export function generateStadiumSeats(): SeatPoint[] {
  const seats: SeatPoint[] = [];

  // 1. VIP Floor Seated (4 baris x 10 kolom = 40 kursi, split kiri-kanan catwalk)
  const vipRows = ["A", "B", "C", "D"];
  vipRows.forEach((rowLabel, rIdx) => {
    const z = -6.8 + rIdx * 1.5;
    for (let c = 1; c <= 10; c++) {
      const sideOffset = c <= 5 ? -1.55 : 1.55;
      const x = (c - 5.5) * 1.38 + sideOffset;
      const numStr = String(c).padStart(2, "0");
      const rotationY = Math.atan2(STAGE_CENTER[0] - x, STAGE_CENTER[2] - z);
      seats.push({
        id: `VIP-${rowLabel}${numStr}`,
        zoneCode: "VIP",
        section: "VIP Floor",
        row: rowLabel,
        col: c,
        position: [x, 0.12, z],
        rotationY,
      });
    }
  });

  // 2. CAT 1 — Tribun Bawah Melingkar (3 baris x 24 kursi = 72 kursi, ada celah lorong antar sektor E/N/W)
  const cat1Rows = ["A", "B", "C"];
  cat1Rows.forEach((rowLabel, rIdx) => {
    const radiusX = 16.6 + rIdx * 1.65;
    const radiusZ = 15.2 + rIdx * 1.65;
    const y = 2.0 + rIdx * 1.2;
    const count = 24;
    const startAngle = -0.1 * Math.PI;
    const endAngle = 1.1 * Math.PI;

    for (let i = 0; i < count; i++) {
      // Celah lorong kecil antara sektor E (0..7), N (8..15), W (16..23)
      const aisleShift = i >= 16 ? 0.04 : i >= 8 ? 0.02 : 0;
      const t = (i / (count - 1)) * 0.96 + aisleShift;
      const angle = startAngle + t * (endAngle - startAngle);
      const x = Math.cos(angle) * radiusX;
      const z = Math.sin(angle) * radiusZ + 2.0;

      const sector = i < 8 ? "E" : i < 16 ? "N" : "W";
      const numStr = String(i + 1).padStart(2, "0");
      const rotationY = Math.atan2(STAGE_CENTER[0] - x, STAGE_CENTER[2] - z);

      seats.push({
        id: `CAT1-${sector}-${rowLabel}${numStr}`,
        zoneCode: "CAT1",
        section:
          sector === "E"
            ? "Tribun Timur Bawah"
            : sector === "N"
              ? "Tribun Utara Bawah"
              : "Tribun Barat Bawah",
        row: rowLabel,
        col: i + 1,
        position: [x, y, z],
        rotationY,
      });
    }
  });

  // 3. CAT 2 — Tribun Atas Melingkar (3 baris x 32 kursi = 96 kursi, dengan lorong sektor)
  const cat2Rows = ["A", "B", "C"];
  cat2Rows.forEach((rowLabel, rIdx) => {
    const radiusX = 23.0 + rIdx * 1.75;
    const radiusZ = 21.4 + rIdx * 1.75;
    const y = 7.2 + rIdx * 1.4;
    const count = 32;
    const startAngle = -0.14 * Math.PI;
    const endAngle = 1.14 * Math.PI;

    for (let i = 0; i < count; i++) {
      const aisleShift = i >= 22 ? 0.04 : i >= 10 ? 0.02 : 0;
      const t = (i / (count - 1)) * 0.96 + aisleShift;
      const angle = startAngle + t * (endAngle - startAngle);
      const x = Math.cos(angle) * radiusX;
      const z = Math.sin(angle) * radiusZ + 2.0;

      const sector = i < 10 ? "E" : i < 22 ? "N" : "W";
      const numStr = String(i + 1).padStart(2, "0");
      const rotationY = Math.atan2(STAGE_CENTER[0] - x, STAGE_CENTER[2] - z);

      seats.push({
        id: `CAT2-${sector}-${rowLabel}${numStr}`,
        zoneCode: "CAT2",
        section:
          sector === "E"
            ? "Tribun Timur Atas"
            : sector === "N"
              ? "Tribun Utara Atas"
              : "Tribun Barat Atas",
        row: rowLabel,
        col: i + 1,
        position: [x, y, z],
        rotationY,
      });
    }
  });

  return seats;
}

export const STADIUM_SEATS: SeatPoint[] = generateStadiumSeats();

/**
 * Menghitung posisi mata penonton yang akurat (sedikit maju di depan sandaran kursi)
 * menghadap langsung ke tengah layar LED panggung utama.
 */
export function getSeatViewCamera(seatPosition: [number, number, number]): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  const dx = STAGE_CENTER[0] - seatPosition[0];
  const dz = STAGE_CENTER[2] - seatPosition[2];
  const len = Math.hypot(dx, dz) || 1;
  const forwardOffset = 0.4;

  return {
    pos: [
      seatPosition[0] + (dx / len) * forwardOffset,
      seatPosition[1] + 1.5,
      seatPosition[2] + (dz / len) * forwardOffset,
    ],
    target: STAGE_CENTER,
  };
}

export function getFestivalViewCamera(): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  return {
    pos: [0, 1.9, 4.2],
    target: STAGE_CENTER,
  };
}
