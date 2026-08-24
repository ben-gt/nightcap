import { Booking } from '@/types';

// ---------------------------------------------------------------------------
// Stay dates and status
//
// A stay's visible status is DERIVED from its dates plus the little real state
// we have (`cancelled`, `checked-in`, `pending`). A past stay can therefore
// never show a forward-looking badge such as "Pending" or "Upcoming".
// ---------------------------------------------------------------------------

export type StayPhase = 'current' | 'upcoming' | 'past';

export type StayStatusKey =
  | 'upcoming'
  | 'pending'
  | 'check-in-today'
  | 'staying'
  | 'check-out-today'
  | 'completed'
  | 'cancelled';

export interface StayStatus {
  key: StayStatusKey;
  /** Badge text. */
  label: string;
  /** One-line explanation shown under the badge so it never needs decoding. */
  detail: string;
  /** Whether the door code is usable right now. */
  codeActive: boolean;
}

export function toLocalDate(dateStr: string): Date {
  return new Date(dateStr + 'T00:00:00');
}

export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export function nightCount(checkIn: string, checkOut: string): number {
  const a = toLocalDate(checkIn);
  const b = toLocalDate(checkOut);
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86_400_000));
}

export function formatShortDate(dateStr: string): string {
  return toLocalDate(dateStr).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

export function formatLongDate(dateStr: string): string {
  return toLocalDate(dateStr).toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Which list section a stay belongs in, purely by date. */
export function stayPhase(booking: Booking, today: Date = startOfToday()): StayPhase {
  const checkIn = toLocalDate(booking.checkIn);
  const checkOut = toLocalDate(booking.checkOut);
  if (checkOut < today) return 'past';
  if (checkIn > today) return 'upcoming';
  return 'current';
}

export function deriveStayStatus(booking: Booking, today: Date = startOfToday()): StayStatus {
  if (booking.status === 'cancelled') {
    return { key: 'cancelled', label: 'Cancelled', detail: 'Nothing was charged', codeActive: false };
  }

  const phase = stayPhase(booking, today);

  if (phase === 'past' || booking.status === 'completed') {
    return {
      key: 'completed',
      label: 'Completed',
      detail: `Checked out ${formatShortDate(booking.checkOut)}`,
      codeActive: false,
    };
  }

  if (phase === 'current') {
    const t = today.getTime();
    if (t === toLocalDate(booking.checkOut).getTime()) {
      return {
        key: 'check-out-today',
        label: 'Check out today',
        detail: 'Door code works until you check out',
        codeActive: true,
      };
    }
    if (booking.status === 'checked-in' || t > toLocalDate(booking.checkIn).getTime()) {
      return { key: 'staying', label: 'Staying now', detail: 'Door code is active', codeActive: true };
    }
    return {
      key: 'check-in-today',
      label: 'Check in today',
      detail: 'Door code is active · pay at the property',
      codeActive: true,
    };
  }

  if (booking.status === 'pending') {
    return {
      key: 'pending',
      label: 'Pending',
      detail: 'Waiting for the host to confirm',
      codeActive: false,
    };
  }

  return {
    key: 'upcoming',
    label: 'Upcoming',
    detail: `Reserved · check in ${formatShortDate(booking.checkIn)} · pay at the property`,
    codeActive: false,
  };
}
