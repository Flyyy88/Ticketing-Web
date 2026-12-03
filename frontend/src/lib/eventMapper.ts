import { ConcertEvent, StadiumZoneCode, TicketTier } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSupabaseTier(row: any, soldCount = 0): TicketTier {
  return {
    id: Number(row.id),
    eventId: Number(row.event_id),
    tierName: String(row.tier_name),
    zoneCode: String(row.zone_code).toUpperCase() as StadiumZoneCode,
    isStanding: Boolean(row.is_standing),
    priceIdr: BigInt(row.price_idr ?? 0),
    maxSupply: Number(row.max_supply),
    sold: soldCount,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSupabaseEvent(row: any, revenueIdr = 0n): ConcertEvent {
  const tiersRaw = Array.isArray(row.ticket_tiers) ? row.ticket_tiers : [];
  const orgObj = Array.isArray(row.organizer) ? row.organizer[0] : row.organizer;

  return {
    id: Number(row.id),
    name: String(row.name),
    description: String(row.description || ""),
    category: String(row.category || "Musik"),
    venue: String(row.venue || ""),
    date: String(row.date || ""),
    imageUrl: String(row.image_url || ""),
    organizerId: row.organizer_id ?? null,
    organizerWallet: String(row.organizer_wallet || ""),
    organizerName: orgObj?.full_name ? String(orgObj.full_name) : undefined,
    isActive: Boolean(row.is_active),
    totalRevenueIdr: revenueIdr,
    tiers: tiersRaw
      .map((t: unknown) => mapSupabaseTier(t))
      .sort((a: TicketTier, b: TicketTier) => a.id - b.id),
  };
}
