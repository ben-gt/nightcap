import { Booking } from '@/types';

// ---------------------------------------------------------------------------
// Door codes
//
// Codes are issued by the server's lock service (simulated by default, TTLock
// when configured) — never generated on the client. The `simulated` flag comes
// from the driver and is stored on the booking so the UI can label demo codes
// honestly; when a real driver issues the code the flag is false and the demo
// notice disappears on its own.
// ---------------------------------------------------------------------------

export interface IssuedDoorCode {
  code: string;
  simulated: boolean;
  startsAt: string;
  endsAt: string;
}

/**
 * Ask the server to issue (or re-issue — it's deterministic per stay while
 * simulated) the door code for a stay. Requires a signed-in session; the
 * SuperTokens fetch interceptor attaches/refreshes cookies automatically.
 * Throws on any failure — callers keep the stay and offer a retry instead of
 * showing a made-up code.
 */
export async function issueDoorCode(
  booking: Pick<Booking, 'id' | 'listingId' | 'checkIn' | 'checkOut'>
): Promise<IssuedDoorCode> {
  const res = await fetch(`/api/stays/${encodeURIComponent(booking.id)}/passcode`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      listingId: booking.listingId,
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
    }),
  });
  if (!res.ok) {
    let message = `Could not get a door code (HTTP ${res.status}).`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // Non-JSON error body; keep the generic message.
    }
    throw new Error(message);
  }
  const data = await res.json();
  if (typeof data?.code !== 'string' || !/^\d{4,9}$/.test(data.code)) {
    throw new Error('The lock service returned an unusable code.');
  }
  return {
    code: data.code,
    simulated: data.simulated === true,
    startsAt: String(data.startsAt ?? ''),
    endsAt: String(data.endsAt ?? ''),
  };
}
