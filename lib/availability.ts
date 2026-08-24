import { Booking, DateBlock, Property, RoomType } from '@/types';

// ---------------------------------------------------------------------------
// Availability
//
// One rule, used by BOTH sides: a room type is bookable for [checkIn, checkOut)
// when it is on sale, no host block covers any of those nights, and fewer
// bookings than physical rooms already overlap the range. The guest map/list,
// the reserve forms, the store's addBooking guard and the host's block editor
// all call these helpers, so a host closing dates genuinely removes the room
// from guest-side availability — there is no second, softer definition.
//
// Dates are YYYY-MM-DD strings; lexicographic comparison is date comparison.
// ---------------------------------------------------------------------------

/** [aStart, aEnd) overlaps [bStart, bEnd) — exclusive-end on both sides. */
export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** The composite listing id the booking store uses for a room type. */
export function listingIdFor(propertyId: string, roomTypeId: string): string {
  return `${propertyId}-${roomTypeId}`;
}

/** Non-cancelled bookings for this room type that overlap the range. */
export function overlappingBookings(
  bookings: Booking[],
  propertyId: string,
  roomTypeId: string,
  checkIn: string,
  checkOut: string
): Booking[] {
  const listingId = listingIdFor(propertyId, roomTypeId);
  return bookings.filter(
    (b) =>
      b.status !== 'cancelled' &&
      b.listingId === listingId &&
      rangesOverlap(b.checkIn, b.checkOut, checkIn, checkOut)
  );
}

/** The first host block covering any night of the range, if one exists. */
export function blockCovering(
  roomType: Pick<RoomType, 'blocks'>,
  checkIn: string,
  checkOut: string
): DateBlock | undefined {
  return (roomType.blocks ?? []).find((blk) => rangesOverlap(blk.start, blk.end, checkIn, checkOut));
}

export type UnavailableReason = 'off-sale' | 'blocked' | 'booked-out';

export interface RoomAvailability {
  available: boolean;
  reason?: UnavailableReason;
  /** Physical rooms of this type still free across the whole range. */
  roomsFree: number;
}

export function roomTypeAvailability(
  propertyId: string,
  roomType: RoomType,
  checkIn: string,
  checkOut: string,
  bookings: Booking[]
): RoomAvailability {
  if (!roomType.available) return { available: false, reason: 'off-sale', roomsFree: 0 };
  if (blockCovering(roomType, checkIn, checkOut)) {
    return { available: false, reason: 'blocked', roomsFree: 0 };
  }
  const taken = overlappingBookings(bookings, propertyId, roomType.id, checkIn, checkOut).length;
  const roomsFree = Math.max(0, roomType.roomCount - taken);
  if (roomsFree === 0) return { available: false, reason: 'booked-out', roomsFree: 0 };
  return { available: true, roomsFree };
}

/** Availability for a derived listing (propertyId-roomTypeId) via the property list. */
export function listingAvailability(
  properties: Property[],
  propertyId: string,
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
  bookings: Booking[]
): RoomAvailability {
  const property = properties.find((p) => p.id === propertyId);
  const roomType = property?.roomTypes.find((rt) => rt.id === roomTypeId);
  if (!property || !roomType) return { available: false, reason: 'off-sale', roomsFree: 0 };
  return roomTypeAvailability(property.id, roomType, checkIn, checkOut, bookings);
}

/** Guest-facing message for an unavailable room. Plain words, no jargon. */
export function unavailableMessage(reason: UnavailableReason | undefined): string {
  switch (reason) {
    case 'blocked':
      return 'The property has closed this room for those dates. Try different dates or another room.';
    case 'booked-out':
      return 'This room is booked out for those dates. Try different dates or another room.';
    default:
      return 'This room isn’t taking reservations right now.';
  }
}

/** Tonight → tomorrow, the range the home screen promises. */
export function tonightRange(): { checkIn: string; checkOut: string } {
  const now = new Date();
  const checkIn = toDateStr(now);
  const t = new Date(now);
  t.setDate(t.getDate() + 1);
  return { checkIn, checkOut: toDateStr(t) };
}

export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
