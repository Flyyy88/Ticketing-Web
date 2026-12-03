export type StadiumZoneCode = "VIP" | "FESTIVAL" | "CAT1" | "CAT2";
export type UserRole = "admin" | "organizer";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  wallet_address: string | null;
  is_active: boolean;
  created_at: string;
}

export interface TicketTier {
  id: number;
  eventId: number;
  tierName: string;
  zoneCode: StadiumZoneCode;
  isStanding: boolean;
  priceIdr: bigint;
  maxSupply: number;
  sold: number;
}

export interface ConcertEvent {
  id: number;
  name: string;
  description: string;
  category: string;
  venue: string;
  date: string;
  imageUrl: string;
  organizerId: string | null;
  organizerWallet: string;
  organizerName?: string;
  isActive: boolean;
  totalRevenueIdr: bigint;
  tiers?: TicketTier[];
}

export interface Ticket {
  id: number;
  eventId: number;
  tierId: number;
  tierName: string;
  zoneCode: string;
  isStanding: boolean;
  seatNumber: string;
  originalPriceIdr: bigint;
  organizer: string;
  owner: string;
  isUsed: boolean;
  isForSale: boolean;
  resalePriceIdr: bigint;
  purchasedAt: number;
}

export interface TicketWithEvent {
  ticket: Ticket;
  event: ConcertEvent | null;
  blockHash?: string;
  blockNumber?: number;
  txHash?: string;
}

export interface PurchaseReceipt {
  eventName: string;
  tierName: string;
  seatLabel: string;
  priceIdr: bigint;
  txHash: string;
  blockHash: string;
  blockNumber: number;
}

export interface BuyVoucherResponse {
  voucher: {
    eventId: number;
    tierId: number;
    tierName: string;
    zoneCode: string;
    isStanding: boolean;
    seatNumber: string;
    priceIdr: string;
    maxSupply: number;
    organizer: string;
    deadline: number;
  };
  signature: string;
}

export interface QRPayload {
  app: "WEB3_TICKET_V1";
  contract: string;
  ticketId: number;
  eventId: number;
  seatNumber: string;
  owner: string;
}

export interface ToastMessage {
  id: string;
  type: "info" | "loading" | "success" | "error";
  title: string;
  description?: string;
  txHash?: string;
  blockHash?: string;
  blockNumber?: number;
}
