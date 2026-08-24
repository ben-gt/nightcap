import { create } from 'zustand';
import {
  Listing,
  Property,
  RoomType,
  Booking,
  BookingFormData,
  UserProfile,
} from '@/types';
import { mockProperties } from '@/data/mock-listings';
import { listingAvailability, unavailableMessage } from '@/lib/availability';

// ── Derive flat listings from properties (one per room type) ──

function deriveListings(properties: Property[]): Listing[] {
  const listings: Listing[] = [];
  for (const prop of properties) {
    for (const rt of prop.roomTypes) {
      const featureValues = rt.features.map((f) => f.value);
      // Merge property amenities + room feature values, deduplicated
      const merged = Array.from(new Set([...prop.amenities, ...featureValues]));

      listings.push({
        id: `${prop.id}-${rt.id}`,
        propertyId: prop.id,
        roomTypeId: rt.id,
        name: prop.name,
        roomTypeName: rt.name,
        description: rt.description || prop.description,
        address: prop.address,
        latitude: prop.latitude,
        longitude: prop.longitude,
        pricePerNight: rt.basePrice,
        currency: prop.currency,
        images: rt.images.length > 0 ? rt.images : prop.images,
        amenities: merged,
        features: rt.features,
        maxGuests: rt.maxGuests,
        beds: rt.beds,
        available: rt.available,
        checkInTime: prop.checkInTime,
        checkOutTime: prop.checkOutTime,
        rating: prop.rating,
        reviewCount: prop.reviewCount,
        type: prop.type,
        roomCount: rt.roomCount,
      });
    }
  }
  return listings;
}

// ── Persistence ──
//
// There is no booking backend yet, so reservations live on the device. Every
// booking carries the id of the account that made it and the guest-facing
// screens only ever read the current user's bookings (see selectMyBookings).
// Only `bookings` is persisted; properties/listings are still the in-memory
// mock catalogue and the user profile is re-hydrated from the session.

// Hand-rolled rather than zustand/middleware's `persist`: its ESM build reads
// `import.meta.env`, which the Metro web bundle cannot evaluate (it throws
// "Cannot use 'import.meta' outside a module" at load and kills hydration).

const BOOKINGS_STORAGE_KEY = 'nightcap.bookings.v1';

const PROFILE_STORAGE_KEY = 'nightcap.profile.v1';

type ProfileOverrides = Partial<Pick<UserProfile, 'name' | 'email' | 'phone'>>;

/** Name/contact edits made on the Profile screen, keyed by account id. */
function loadProfileOverrides(userId: string): ProfileOverrides {
  const storage = bookingsStorage();
  if (!storage) return {};
  try {
    const all = JSON.parse(storage.getItem(PROFILE_STORAGE_KEY) || '{}');
    const mine = all?.[userId];
    return mine && typeof mine === 'object' ? mine : {};
  } catch {
    return {};
  }
}

function saveProfileOverrides(userId: string, overrides: ProfileOverrides) {
  const storage = bookingsStorage();
  if (!storage) return;
  try {
    const all = JSON.parse(storage.getItem(PROFILE_STORAGE_KEY) || '{}');
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ ...all, [userId]: overrides }));
  } catch {
    // Storage full or unavailable: the edit still applies for this session.
  }
}

interface PersistedBookings {
  version: 1;
  bookings: Booking[];
}

// ── Property persistence ──
//
// Hosts create and edit properties on-device (there is no property backend
// yet, same deliberate scope as bookings). The whole catalogue is persisted
// once anything changes, so a host's new listing, price changes and closed
// dates survive a reload. Until the first change, the in-memory mock
// catalogue is used as-is (and future catalogue updates still show).

const PROPERTIES_STORAGE_KEY = 'nightcap.properties.v1';

interface PersistedProperties {
  version: 1;
  properties: Property[];
}

function loadProperties(): Property[] | null {
  try {
    const raw = bookingsStorage()?.getItem(PROPERTIES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedProperties> | null;
    if (!parsed || !Array.isArray(parsed.properties)) return null;
    const valid = parsed.properties.filter(
      (p): p is Property =>
        !!p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.roomTypes)
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

function saveProperties(properties: Property[]) {
  try {
    const payload: PersistedProperties = { version: 1, properties };
    bookingsStorage()?.setItem(PROPERTIES_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Could not persist properties:', e);
  }
}

/** localStorage on web; nothing elsewhere (AsyncStorage is not installed). */
function bookingsStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function loadBookings(): Booking[] {
  try {
    const raw = bookingsStorage()?.getItem(BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<PersistedBookings> | null;
    if (!parsed || !Array.isArray(parsed.bookings)) return [];
    // Drop anything that pre-dates user-scoped bookings (no owner => unusable).
    return parsed.bookings
      .filter(
        (b): b is Booking => !!b && typeof b.id === 'string' && typeof b.userId === 'string'
      )
      // Migration: codes saved before the lock service existed were generated
      // client-side and never opened anything. Mark them simulated so the UI
      // labels them honestly instead of presenting them as real lock codes.
      .map((b) =>
        b.accessCode && b.codeSimulated === undefined ? { ...b, codeSimulated: true } : b
      );
  } catch {
    return [];
  }
}

function saveBookings(bookings: Booking[]) {
  try {
    const payload: PersistedBookings = { version: 1, bookings };
    bookingsStorage()?.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('Could not persist bookings:', e);
  }
}

// ── Store ──

interface AppState {
  properties: Property[];
  listings: Listing[]; // derived from properties
  bookings: Booking[];
  selectedListing: Listing | null;
  userLocation: { latitude: number; longitude: number } | null;
  user: UserProfile | null;

  setUserLocation: (location: { latitude: number; longitude: number } | null) => void;
  setSelectedListing: (listing: Listing | null) => void;
  setUser: (user: UserProfile) => void;
  clearUser: () => void;
  updateUser: (updates: Partial<UserProfile>) => void;
  /**
   * Reserve a room for the signed-in user. Nothing is charged: the guest pays
   * the property on arrival. Throws if nobody is signed in.
   */
  addBooking: (formData: BookingFormData, listing: Listing) => Booking;
  updateBookingStatus: (bookingId: string, status: Booking['status']) => void;
  /**
   * Attach a server-issued door code to a stay. The `simulated` flag comes
   * from the lock driver and is stored verbatim — it is the single source of
   * truth for the demo-code notice.
   */
  setBookingCode: (
    bookingId: string,
    issued: { code: string; simulated: boolean; startsAt: string; endsAt: string }
  ) => void;

  // Property management (admin)
  addProperty: (property: Property) => void;
  updateProperty: (id: string, updates: Partial<Omit<Property, 'roomTypes'>>) => void;
  deleteProperty: (id: string) => void;

  // Room type management (admin)
  addRoomType: (propertyId: string, roomType: RoomType) => void;
  updateRoomType: (propertyId: string, roomTypeId: string, updates: Partial<RoomType>) => void;
  deleteRoomType: (propertyId: string, roomTypeId: string) => void;

  // Backward-compat shims used by existing admin pages
  addListing: (listing: Listing) => void;
  updateListing: (id: string, updates: Partial<Listing>) => void;
  deleteListing: (id: string) => void;
}

export const useStore = create<AppState>()((set, get) => {
  const initialProperties = loadProperties() ?? mockProperties;
  const initialListings = deriveListings(initialProperties);

  return {
    properties: initialProperties,
    listings: initialListings,
    bookings: loadBookings(),
    selectedListing: null,
    userLocation: null,
    user: null,

    setUserLocation: (location) => set({ userLocation: location }),
    setSelectedListing: (listing) => set({ selectedListing: listing }),
    // Session hydration supplies the account identity; anything the user
    // typed on the Profile screen earlier is layered on top.
    setUser: (user) => set({ user: { ...user, ...loadProfileOverrides(user.id) } }),
    clearUser: () => set({ user: null }),
    updateUser: (updates) =>
      set((state) => {
        if (!state.user) return { user: null };
        const user = { ...state.user, ...updates };
        saveProfileOverrides(user.id, { name: user.name, email: user.email, phone: user.phone });
        return { user };
      }),

    addBooking: (formData, listing) => {
      const user = get().user;
      if (!user) throw new Error('You need to be signed in to reserve a room.');
      // Backstop for every reserve path: a room the host has closed, taken
      // off sale or that is booked out for these dates cannot be reserved,
      // no matter which form submitted it.
      const avail = listingAvailability(
        get().properties,
        listing.propertyId,
        listing.roomTypeId,
        formData.checkIn,
        formData.checkOut,
        get().bookings
      );
      if (!avail.available) throw new Error(unavailableMessage(avail.reason));
      const checkIn = new Date(formData.checkIn);
      const checkOut = new Date(formData.checkOut);
      const nights = Math.max(
        1,
        Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24))
      );

      const booking: Booking = {
        id: `b${Date.now()}`,
        userId: user.id,
        listingId: listing.id,
        propertyId: listing.propertyId,
        roomTypeId: listing.roomTypeId,
        guestName: formData.guestName,
        guestEmail: formData.guestEmail,
        guestPhone: formData.guestPhone,
        checkIn: formData.checkIn,
        checkOut: formData.checkOut,
        totalPrice: listing.pricePerNight * nights,
        status: 'confirmed',
        // No accessCode yet: the door code comes from the server's lock
        // service (see lib/doorCode.ts). Until it arrives the UI says so —
        // codes are never invented client-side.
        createdAt: new Date().toISOString(),
      };

      set((state) => ({ bookings: [...state.bookings, booking] }));
      return booking;
    },

    updateBookingStatus: (bookingId, status) =>
      set((state) => ({
        bookings: state.bookings.map((b) => (b.id === bookingId ? { ...b, status } : b)),
      })),

    setBookingCode: (bookingId, issued) =>
      set((state) => ({
        bookings: state.bookings.map((b) =>
          b.id === bookingId
            ? {
                ...b,
                accessCode: issued.code,
                codeSimulated: issued.simulated,
                codeStartsAt: issued.startsAt,
                codeEndsAt: issued.endsAt,
              }
            : b
        ),
      })),

    // ── Property CRUD ──

    addProperty: (property) =>
      set((state) => {
        const properties = [...state.properties, property];
        return { properties, listings: deriveListings(properties) };
      }),

    updateProperty: (id, updates) =>
      set((state) => {
        const properties = state.properties.map((p) =>
          p.id === id ? { ...p, ...updates } : p
        );
        return { properties, listings: deriveListings(properties) };
      }),

    deleteProperty: (id) =>
      set((state) => {
        const properties = state.properties.filter((p) => p.id !== id);
        return { properties, listings: deriveListings(properties) };
      }),

    // ── Room type CRUD ──

    addRoomType: (propertyId, roomType) =>
      set((state) => {
        const properties = state.properties.map((p) =>
          p.id === propertyId ? { ...p, roomTypes: [...p.roomTypes, roomType] } : p
        );
        return { properties, listings: deriveListings(properties) };
      }),

    updateRoomType: (propertyId, roomTypeId, updates) =>
      set((state) => {
        const properties = state.properties.map((p) =>
          p.id === propertyId
            ? {
                ...p,
                roomTypes: p.roomTypes.map((rt) =>
                  rt.id === roomTypeId ? { ...rt, ...updates } : rt
                ),
              }
            : p
        );
        return { properties, listings: deriveListings(properties) };
      }),

    deleteRoomType: (propertyId, roomTypeId) =>
      set((state) => {
        const properties = state.properties.map((p) =>
          p.id === propertyId
            ? { ...p, roomTypes: p.roomTypes.filter((rt) => rt.id !== roomTypeId) }
            : p
        );
        return { properties, listings: deriveListings(properties) };
      }),

    // ── Backward-compat shims (used by existing pages until fully migrated) ──

    addListing: (_listing) => {
      // No-op: use addProperty + addRoomType instead
    },

    updateListing: (id, updates) => {
      // Parse composite id: propertyId-roomTypeId
      const parts = id.split('-');
      if (parts.length >= 2) {
        const propertyId = parts[0];
        const roomTypeId = parts.slice(1).join('-');
        const rtUpdates: Partial<RoomType> = {};
        if (updates.available !== undefined) rtUpdates.available = updates.available;
        if (Object.keys(rtUpdates).length > 0) {
          get().updateRoomType(propertyId, roomTypeId, rtUpdates);
        }
      }
    },

    deleteListing: (id) => {
      const parts = id.split('-');
      if (parts.length >= 2) {
        const propertyId = parts[0];
        const roomTypeId = parts.slice(1).join('-');
        get().deleteRoomType(propertyId, roomTypeId);
      }
    },
  };
});

// Write-through: every change to `bookings` or `properties` is saved so it
// survives a reload (new listings, price changes, closed dates included).
useStore.subscribe((state, prev) => {
  if (state.bookings !== prev.bookings) saveBookings(state.bookings);
  if (state.properties !== prev.properties) saveProperties(state.properties);
});

// ── Selectors ──

/** Bookings owned by the signed-in user (empty when signed out). */
export function selectMyBookings(state: Pick<AppState, 'bookings' | 'user'>): Booking[] {
  const userId = state.user?.id;
  if (!userId) return [];
  return state.bookings.filter((b) => b.userId === userId);
}

/** Properties owned by the signed-in account (a host's own places, only). */
export function selectMyProperties(state: Pick<AppState, 'properties' | 'user'>): Property[] {
  const userId = state.user?.id;
  if (!userId) return [];
  return state.properties.filter((p) => p.vendorId === userId);
}

/**
 * Someone is a host when they own at least one property (created via the
 * listing flow) or carry a server-granted vendor/admin role. Everyone else —
 * signed out or plain guest — never sees the host surface.
 */
export function selectIsHost(state: Pick<AppState, 'properties' | 'user'>): boolean {
  if (!state.user) return false;
  return state.user.isVendor || selectMyProperties(state).length > 0;
}

/** Bookings made by any guest at the signed-in host's properties. */
export function selectHostBookings(
  state: Pick<AppState, 'properties' | 'user' | 'bookings'>
): Booking[] {
  const mine = new Set(selectMyProperties(state).map((p) => p.id));
  if (mine.size === 0) return [];
  // Old bookings may pre-date the propertyId field; fall back to the
  // listingId prefix (`propertyId-roomTypeId`).
  return state.bookings.filter((b) => mine.has(b.propertyId ?? b.listingId.split('-')[0]));
}

/** Look up one of the signed-in user's bookings by id; never another account's. */
export function selectMyBooking(
  state: Pick<AppState, 'bookings' | 'user'>,
  id: string | undefined
): Booking | undefined {
  if (!id) return undefined;
  return selectMyBookings(state).find((b) => b.id === id);
}
