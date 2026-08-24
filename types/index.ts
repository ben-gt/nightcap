// ── Feature system (categorised, filterable, fully customisable) ──

export type FeatureCategory =
  | 'bedding'
  | 'kitchen'
  | 'bathroom'
  | 'entertainment'
  | 'outdoor'
  | 'accessibility'
  | 'comfort'
  | 'connectivity'
  | 'custom';

export interface RoomFeature {
  category: FeatureCategory;
  value: string;
}

// ── Property & Room hierarchy ──

export type PropertyType = 'cabin' | 'motel' | 'pod' | 'rv-park' | 'lodge' | 'campground';

/**
 * A host-declared closure of a room type: maintenance, owner use, whatever.
 * `start` is the first closed night, `end` is exclusive (the morning it
 * reopens) — the same [checkIn, checkOut) convention bookings use, so one
 * overlap rule covers both.
 */
export interface DateBlock {
  id: string;
  start: string; // YYYY-MM-DD, first night closed
  end: string; // YYYY-MM-DD, exclusive — first night open again
  reason?: string;
}

export interface RoomType {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  beds: string; // e.g. "1 King", "2 Queen", "1 King + 2 Single"
  maxGuests: number;
  features: RoomFeature[];
  roomCount: number; // how many physical rooms of this type
  images: string[];
  layout?: string; // optional layout variant label
  available: boolean;
  /** Dates the host has closed this room type (out of service / owner use). */
  blocks?: DateBlock[];
}

export interface Property {
  id: string;
  vendorId: string;
  name: string;
  description: string;
  type: PropertyType;
  address: string;
  latitude: number;
  longitude: number;
  currency: string;
  images: string[];
  amenities: string[]; // property-level: Parking, Pool, Restaurant, etc.
  checkInTime: string;
  checkOutTime: string;
  /** Only present once real guest reviews exist. Never fabricate these. */
  rating?: number;
  reviewCount?: number;
  roomTypes: RoomType[];
}

// ── Room type presets (starting points, fully editable) ──

export interface RoomTypePreset {
  key: string;
  name: string;
  description: string;
  beds: string;
  maxGuests: number;
  features: RoomFeature[];
  suggestedPrice: number;
}

// ── Derived flat listing (backward compat for guest-facing UI) ──

export interface Listing {
  id: string;
  propertyId: string;
  roomTypeId: string;
  name: string;
  roomTypeName: string;
  description: string;
  address: string;
  latitude: number;
  longitude: number;
  pricePerNight: number;
  currency: string;
  images: string[];
  amenities: string[]; // merged: property amenities + room feature values
  features: RoomFeature[]; // structured room features for filtering
  maxGuests: number;
  beds: string;
  available: boolean;
  checkInTime: string;
  checkOutTime: string;
  /** Only present once real guest reviews exist (see Property). */
  rating?: number;
  reviewCount?: number;
  type: PropertyType;
  roomCount: number;
}

// ── Booking ──

export interface Booking {
  id: string;
  /** SuperTokens user id of the account that made the reservation. */
  userId: string;
  listingId: string;
  propertyId?: string;
  roomTypeId?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  /** Amount due at the property on arrival. Nothing is charged in-app. */
  totalPrice: number;
  status: 'pending' | 'confirmed' | 'checked-in' | 'completed' | 'cancelled';
  /**
   * Door code issued by the server's lock service. Absent until issuing
   * succeeds — the UI must show "not available yet" + retry, never a
   * client-invented or stale code.
   */
  accessCode?: string;
  /**
   * True when the code came from the simulated lock driver (no real lock).
   * Drives the demo-code notice in the UI; a real and a demo code must never
   * be confusable in data.
   */
  codeSimulated?: boolean;
  /** Hour-rounded validity window reported by the lock service (ISO). */
  codeStartsAt?: string;
  codeEndsAt?: string;
  createdAt: string;
}

export interface BookingFormData {
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
}

export interface PaymentIntent {
  id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed';
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  identityStatus: 'unverified' | 'pending' | 'verified';
  paymentStatus: 'none' | 'pending' | 'active';
  paymentLast4?: string;
  isVendor: boolean;
  createdAt: string;
}
