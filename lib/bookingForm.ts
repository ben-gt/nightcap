import { BookingFormData, UserProfile } from '@/types';

// Shared by the full reserve form (app/booking/[id].tsx) and the quick-book
// sheet on the home screen, so both paths hold the same bar: a stay is never
// created without a reachable guest.

export type BookingField = keyof BookingFormData;

export const REQUIRED_LABELS: Record<BookingField, string> = {
  guestPhone: 'phone number',
  guestName: 'name',
  guestEmail: 'email',
  checkIn: 'check-in date',
  checkOut: 'check-out date',
};

/** Pure validation — a form is submittable only when this returns no errors. */
export function validateBookingForm(form: BookingFormData): Partial<Record<BookingField, string>> {
  const e: Partial<Record<BookingField, string>> = {};
  const digits = form.guestPhone.replace(/\D/g, '');
  if (!form.guestPhone.trim()) e.guestPhone = 'Enter a phone number so the property can reach you.';
  else if (digits.length < 8) e.guestPhone = 'That phone number looks too short. Include the area code.';
  if (!form.guestName.trim()) e.guestName = 'Enter the name the property should expect.';
  if (!form.guestEmail.trim()) e.guestEmail = 'Enter an email so we can send your stay details.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.guestEmail.trim())) e.guestEmail = 'Check the email address — it should look like name@example.com.';
  if (new Date(form.checkOut) <= new Date(form.checkIn)) e.checkOut = 'Check-out must be at least one night after check-in.';
  return e;
}

/** "phone number", "name" → "Add your phone number and name to reserve." */
export function missingFieldsHint(errors: Partial<Record<BookingField, string>>): string {
  const missing = (Object.keys(errors) as BookingField[]).map((f) => REQUIRED_LABELS[f]);
  const list =
    missing.length === 1
      ? missing[0]
      : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
  return `Add your ${list} to reserve.`;
}

/**
 * Details typed while reserving fill any EMPTY profile fields, so the next
 * reservation is pre-filled and needs no typing. Never overwrites something
 * the user already set. Returns null when there is nothing to backfill.
 */
export function profileBackfill(
  user: Pick<UserProfile, 'name' | 'email' | 'phone'>,
  form: BookingFormData
): Partial<Pick<UserProfile, 'name' | 'email' | 'phone'>> | null {
  const fill: Partial<Pick<UserProfile, 'name' | 'email' | 'phone'>> = {};
  if (!user.name.trim() && form.guestName.trim()) fill.name = form.guestName.trim();
  if (!user.email.trim() && form.guestEmail.trim()) fill.email = form.guestEmail.trim();
  if (!user.phone.trim() && form.guestPhone.trim()) fill.phone = form.guestPhone.trim();
  return Object.keys(fill).length > 0 ? fill : null;
}
