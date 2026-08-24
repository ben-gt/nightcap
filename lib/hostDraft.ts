import { PropertyType, RoomFeature } from '@/types';

// ---------------------------------------------------------------------------
// Listing-flow drafts
//
// The listing wizard saves every change here (hand-rolled localStorage, same
// reasoning as the booking store — zustand's persist middleware is off-limits
// because its ESM build reads import.meta). Drafts are keyed by account id so
// an interruption, a dropped connection or a reload never loses the work.
// ---------------------------------------------------------------------------

const DRAFT_STORAGE_KEY = 'nightcap.hostDraft.v1';

export interface DraftRoom {
  /** Preset key it started from (informational only — everything is editable). */
  presetKey: string;
  name: string;
  description: string;
  beds: string;
  maxGuests: number;
  features: RoomFeature[];
  price: number;
  count: number;
}

export interface ListingDraft {
  version: 1;
  /** 0-based wizard step to resume on. */
  step: number;
  name: string;
  type: PropertyType;
  /** '24/7' or 'HH:MM' — same convention the catalogue uses. */
  checkInTime: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  rooms: DraftRoom[];
  /** Data-URL photos the host actually picked (downscaled). Never stock images. */
  images: string[];
  updatedAt: string;
}

export function emptyDraft(): ListingDraft {
  return {
    version: 1,
    step: 0,
    name: '',
    type: 'motel',
    checkInTime: '24/7',
    address: '',
    latitude: null,
    longitude: null,
    rooms: [],
    images: [],
    updatedAt: new Date().toISOString(),
  };
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readAll(): Record<string, ListingDraft> {
  try {
    const raw = storage()?.getItem(DRAFT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadDraft(userId: string): ListingDraft | null {
  const draft = readAll()[userId];
  if (!draft || draft.version !== 1) return null;
  return draft;
}

/** True when the saved draft has anything the host typed (worth resuming). */
export function draftHasContent(draft: ListingDraft | null): draft is ListingDraft {
  return !!draft && (draft.name.trim().length > 0 || draft.rooms.length > 0 || draft.latitude !== null);
}

export function saveDraft(userId: string, draft: ListingDraft): boolean {
  const store = storage();
  if (!store) return false;
  try {
    const all = readAll();
    all[userId] = { ...draft, updatedAt: new Date().toISOString() };
    store.setItem(DRAFT_STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    // Usually quota (photos are the heavy part). The caller tells the host
    // honestly instead of pretending the save happened.
    return false;
  }
}

export function clearDraft(userId: string) {
  const store = storage();
  if (!store) return;
  try {
    const all = readAll();
    delete all[userId];
    store.setItem(DRAFT_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Nothing sensible to do; the draft simply lingers.
  }
}
