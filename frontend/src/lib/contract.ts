import abi from "./abi.json";
import { StadiumZoneCode, Ticket } from "./types";

export const CONCERT_TICKET_ABI = abi;

export const SEPOLIA_CHAIN_ID = 11155111;
export const SEPOLIA_CHAIN_HEX = "0xaa36a7";

export const SEPOLIA_RPC_URL =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ||
  "https://ethereum-sepolia-rpc.publicnode.com";

export const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "";

export function isContractConfigured(): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);
}

export const ZONE_MAX_CAPACITY: Record<StadiumZoneCode, number> = {
  VIP: 40,
  CAT1: 72,
  CAT2: 96,
  FESTIVAL: 5000,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseTicket(raw: any): Ticket {
  return {
    id: Number(raw.id ?? raw[0]),
    eventId: Number(raw.eventId ?? raw[1]),
    tierId: Number(raw.tierId ?? raw[2]),
    tierName: String(raw.tierName ?? raw[3]),
    zoneCode: String(raw.zoneCode ?? raw[4]),
    isStanding: Boolean(raw.isStanding ?? raw[5]),
    seatNumber: String(raw.seatNumber ?? raw[6]),
    originalPriceIdr: BigInt(raw.originalPriceIdr ?? raw[7] ?? 0),
    organizer: String(raw.organizer ?? raw[8]),
    owner: String(raw.owner ?? raw[9]),
    isUsed: Boolean(raw.isUsed ?? raw[10]),
    isForSale: Boolean(raw.isForSale ?? raw[11]),
    resalePriceIdr: BigInt(raw.resalePriceIdr ?? raw[12] ?? 0),
    purchasedAt: Number(raw.purchasedAt ?? raw[13]),
  };
}

export const PRESET_POSTERS = [
  {
    label: "Stadion Konser Malam (GBK Vibe)",
    url: "https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Festival Musik Lampu Panggung",
    url: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Live Band & Crowd",
    url: "https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80",
  },
  {
    label: "Konser Indie & Akustik",
    url: "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80",
  },
];

export const EVENT_CATEGORIES = ["Musik", "Festival", "Indie", "Kampus"] as const;
