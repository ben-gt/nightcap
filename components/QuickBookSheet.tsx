import { useMemo, useState } from 'react';
import { StyleSheet, View, Text, Pressable, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing, BorderRadius, Shadows } from '@/constants/theme';
import { Listing, PropertyType, BookingFormData } from '@/types';
import { useStore } from '@/store';
import { issueDoorCode } from '@/lib/doorCode';
import { listingAvailability, unavailableMessage } from '@/lib/availability';
import { validateBookingForm, missingFieldsHint, profileBackfill } from '@/lib/bookingForm';
import { formatDistance } from '@/lib/geo';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import DateSelector from '@/components/DateSelector';
import ListingImage from '@/components/ListingImage';

interface QuickBookSheetProps {
  listing: Listing;
  distanceKm?: number;
  onClose: () => void;
}

const typeLabels: Record<PropertyType, string> = {
  cabin: 'Cabin',
  motel: 'Motel',
  pod: 'Sleep Pod',
  'rv-park': 'RV Park',
  lodge: 'Lodge',
  campground: 'Campground',
};

function formatDay(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/**
 * The book-it-now sheet on the home screen. Opens pre-filled with tonight →
 * tomorrow and the signed-in guest's saved details, so a returning guest
 * confirms a stay in two taps from here (choose room → Reserve → Confirm).
 * Same validation bar and pay-at-property terms as the full reserve form;
 * the final Confirm step is never skipped.
 */
export default function QuickBookSheet({ listing, distanceKm, onClose }: QuickBookSheetProps) {
  const router = useRouter();
  const user = useStore((s) => s.user);
  const addBooking = useStore((s) => s.addBooking);
  const setBookingCode = useStore((s) => s.setBookingCode);
  const updateUser = useStore((s) => s.updateUser);

  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const [form, setForm] = useState<BookingFormData>({
    checkIn: today,
    checkOut: tomorrow,
    guestName: user?.name ?? '',
    guestEmail: user?.email ?? '',
    guestPhone: user?.phone ?? '',
  });
  const [stage, setStage] = useState<'details' | 'confirm'>('details');
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // The same rule the host's closed-dates editor and the store guard use:
  // dates a host has blocked (or that are booked out) can't be reserved.
  const properties = useStore((s) => s.properties);
  const allBookings = useStore((s) => s.bookings);
  const availability = useMemo(
    () =>
      listingAvailability(
        properties,
        listing.propertyId,
        listing.roomTypeId,
        form.checkIn,
        form.checkOut,
        allBookings
      ),
    [properties, listing.propertyId, listing.roomTypeId, form.checkIn, form.checkOut, allBookings]
  );

  const allErrors = useMemo(() => validateBookingForm(form), [form]);
  const isValid = Object.keys(allErrors).length === 0 && availability.available;
  // Saved details show as a summary line; the inputs only unfold when
  // something is missing/invalid or the guest asks to edit.
  const guestDetailsComplete = !allErrors.guestName && !allErrors.guestEmail && !allErrors.guestPhone;
  const [editingGuest, setEditingGuest] = useState(!guestDetailsComplete);

  const nights = Math.max(
    1,
    Math.ceil((new Date(form.checkOut).getTime() - new Date(form.checkIn).getTime()) / 86400000)
  );
  const total = listing.pricePerNight * nights;

  async function handleConfirm() {
    if (!isValid || loading) return;
    setSubmitError(null);
    setLoading(true);
    try {
      // No payment is taken: the reservation is written to the persisted
      // booking store and the guest pays the property on arrival.
      const booking = addBooking(form, listing);
      if (user) {
        const fill = profileBackfill(user, form);
        if (fill) updateUser(fill);
      }
      // Ask the server's lock service for the door code. If it fails the stay
      // still stands — the confirmation shows "code not available yet" with a
      // retry instead of inventing a code client-side.
      try {
        const issued = await issueDoorCode(booking);
        setBookingCode(booking.id, issued);
      } catch (codeError) {
        console.warn('Door code could not be issued yet:', codeError);
      }
      router.replace(`/confirmation/${booking.id}?new=1`);
    } catch (e: any) {
      setSubmitError(e?.message ?? 'Could not save your reservation. Please try again.');
      setLoading(false);
    }
  }

  return (
    <View style={styles.container} testID="quickbook-sheet">
      <View style={styles.handle} />
      <Pressable
        style={styles.closeButton}
        onPress={onClose}
        accessibilityLabel="Close booking sheet"
        accessibilityRole="button"
        hitSlop={6}
      >
        <Ionicons name="close" size={20} color={Colors.textLo} />
      </Pressable>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Property summary — tapping it opens the full details page */}
        <Pressable
          onPress={() => {
            onClose();
            router.push(`/listing/${listing.id}`);
          }}
          style={styles.summaryRow}
          accessibilityRole="button"
          accessibilityLabel={`View full details for ${listing.name}`}
        >
          <ListingImage uri={listing.images[0]} style={styles.image} showLabel />
          <View style={styles.info}>
            <View style={styles.tagRow}>
              <View style={styles.typeTag}>
                <Text style={styles.typeText}>{typeLabels[listing.type]}</Text>
              </View>
              {distanceKm != null && <Text style={styles.distance}>{formatDistance(distanceKm)} away</Text>}
            </View>
            <Text style={styles.name} numberOfLines={1}>{listing.name}</Text>
            <Text style={styles.address} numberOfLines={1}>{listing.address}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>${listing.pricePerNight}</Text>
              <Text style={styles.perNight}>/night</Text>
              {listing.rating != null && (listing.reviewCount ?? 0) > 0 && (
                <Text style={styles.rating}>  ★ {listing.rating}</Text>
              )}
              <Text style={styles.detailsLink}>Details ›</Text>
            </View>
          </View>
        </Pressable>

        {!user ? (
          // Reserving needs an account (the stay is tied to it). Say so
          // rather than letting a dead-end form be filled in.
          <View style={styles.signInBlock}>
            <Text style={styles.signInText}>
              Sign in to reserve — it takes under a minute and your details are remembered for next time.
            </Text>
            <Button
              title="Sign in to reserve"
              onPress={() => {
                onClose();
                router.push('/login');
              }}
              size="lg"
            />
          </View>
        ) : stage === 'details' ? (
          <>
            <DateSelector
              checkIn={form.checkIn}
              checkOut={form.checkOut}
              onChangeCheckIn={(v) => setForm((f) => ({ ...f, checkIn: v }))}
              onChangeCheckOut={(v) => setForm((f) => ({ ...f, checkOut: v }))}
              error={allErrors.checkOut}
            />

            {/* Guest details: summary line when saved, inputs when not */}
            {editingGuest ? (
              <View>
                <Text style={styles.sectionTitle}>Your details</Text>
                <Input
                  label="Phone"
                  required
                  value={form.guestPhone}
                  onChangeText={(v) => setForm((f) => ({ ...f, guestPhone: v }))}
                  placeholder="e.g. 0412 345 678"
                  error={form.guestPhone ? allErrors.guestPhone : undefined}
                  keyboardType="phone-pad"
                  icon={<Ionicons name="call-outline" size={18} color={Colors.textLo} />}
                />
                <Input
                  label="Full name"
                  required
                  value={form.guestName}
                  onChangeText={(v) => setForm((f) => ({ ...f, guestName: v }))}
                  placeholder="e.g. Dave Mitchell"
                  error={form.guestName ? allErrors.guestName : undefined}
                  autoCapitalize="words"
                  icon={<Ionicons name="person-outline" size={18} color={Colors.textLo} />}
                />
                <Input
                  label="Email"
                  required
                  value={form.guestEmail}
                  onChangeText={(v) => setForm((f) => ({ ...f, guestEmail: v }))}
                  placeholder="e.g. dave@email.com"
                  error={form.guestEmail ? allErrors.guestEmail : undefined}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  icon={<Ionicons name="mail-outline" size={18} color={Colors.textLo} />}
                />
              </View>
            ) : (
              <View style={styles.guestSummary}>
                <Ionicons name="person-circle-outline" size={20} color={Colors.textMid} />
                <Text style={styles.guestSummaryText} numberOfLines={1}>
                  Reserving as {form.guestName} · {form.guestPhone}
                </Text>
                <Pressable
                  onPress={() => setEditingGuest(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Edit guest details"
                  hitSlop={10}
                  style={styles.guestEdit}
                >
                  <Text style={styles.guestEditText}>Edit</Text>
                </Pressable>
              </View>
            )}

            {/* Total + terms, always visible before the CTA */}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>
                ${listing.pricePerNight} × {nights} night{nights > 1 ? 's' : ''} · total due at property
              </Text>
              <Text style={styles.totalValue} testID="quickbook-total">${total} AUD</Text>
            </View>
            <View style={styles.payNote}>
              <Ionicons name="storefront-outline" size={14} color={Colors.textLo} />
              <Text style={styles.payNoteText}>
                No card needed to reserve. You pay the property directly when you arrive.
              </Text>
            </View>

            {!availability.available && (
              <Text style={styles.availabilityError} testID="quickbook-unavailable">
                {unavailableMessage(availability.reason)}
              </Text>
            )}

            <Button
              title="Reserve — pay at property"
              onPress={() => setStage('confirm')}
              disabled={!isValid}
              size="lg"
            />
            {!isValid && availability.available && (
              <Text style={styles.ctaHint} testID="quickbook-hint">
                {missingFieldsHint(allErrors)}
              </Text>
            )}
          </>
        ) : (
          <>
            {/* Confirm step: everything the guest is agreeing to, restated. */}
            <Text style={styles.sectionTitle}>Confirm your stay</Text>
            <View style={styles.confirmCard}>
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>Dates</Text>
                <Text style={styles.confirmValue}>
                  {formatDay(form.checkIn)} → {formatDay(form.checkOut)} · {nights} night{nights > 1 ? 's' : ''}
                </Text>
              </View>
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>Room</Text>
                <Text style={styles.confirmValue} numberOfLines={1}>{listing.roomTypeName}</Text>
              </View>
              <View style={styles.confirmRow}>
                <Text style={styles.confirmLabel}>Guest</Text>
                <Text style={styles.confirmValue} numberOfLines={1}>{form.guestName} · {form.guestPhone}</Text>
              </View>
              <View style={styles.confirmDivider} />
              <View style={styles.confirmRow}>
                <Text style={styles.confirmTotalLabel}>Total due at property</Text>
                <Text style={styles.confirmTotalValue}>${total} AUD</Text>
              </View>
              <Text style={styles.confirmTerms}>
                Nothing is charged now — you pay the property when you arrive.
              </Text>
            </View>

            {submitError && <Text style={styles.submitError}>{submitError}</Text>}

            <Button title="Confirm reservation" onPress={handleConfirm} loading={loading} size="lg" />
            <Button title="Back" variant="ghost" onPress={() => setStage('details')} size="md" />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.bgElevated,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderColor: Colors.border,
    maxHeight: '100%',
    ...Shadows.lg,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingTop: 0,
    gap: Spacing.sm,
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: Colors.textLo,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
  },
  closeButton: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.md,
    zIndex: 1,
    width: 44,
    height: 44,
    borderRadius: BorderRadius.pill,
    backgroundColor: Colors.bgElevatedHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.xs,
    paddingRight: 48, // clear of the close button
  },
  image: {
    width: 88,
    height: 88,
    borderRadius: BorderRadius.md,
  },
  info: {
    flex: 1,
    justifyContent: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  typeTag: {
    backgroundColor: Colors.accentMuted,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  typeText: {
    color: Colors.accent,
    fontSize: FontSize.caption,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  distance: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
    fontWeight: '600',
    fontFamily: 'Inter-SemiBold',
  },
  name: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
    marginBottom: 2,
  },
  address: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    marginBottom: Spacing.xs,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  price: {
    color: Colors.accent,
    fontSize: FontSize.h2,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  perNight: {
    color: Colors.textMid,
    fontSize: FontSize.label,
  },
  rating: {
    color: Colors.warning,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  detailsLink: {
    color: Colors.accent,
    fontSize: FontSize.small,
    fontWeight: '600',
    marginLeft: 'auto',
  },
  signInBlock: {
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  signInText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    lineHeight: 20,
  },
  sectionTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
    marginBottom: Spacing.sm,
  },
  guestSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  guestSummaryText: {
    flex: 1,
    color: Colors.textMid,
    fontSize: FontSize.label,
  },
  guestEdit: {
    minHeight: 44,
    justifyContent: 'center',
  },
  guestEditText: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '700',
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  totalLabel: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    flexShrink: 1,
  },
  totalValue: {
    color: Colors.accent,
    fontSize: FontSize.h2,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  payNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xs,
  },
  payNoteText: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    lineHeight: 18,
    flex: 1,
  },
  ctaHint: {
    color: Colors.textLo,
    fontSize: FontSize.label,
    textAlign: 'center',
  },
  availabilityError: {
    color: Colors.danger,
    fontSize: FontSize.label,
    lineHeight: 20,
    marginBottom: Spacing.xs,
  },
  confirmCard: {
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  confirmLabel: {
    color: Colors.textLo,
    fontSize: FontSize.label,
  },
  confirmValue: {
    color: Colors.textHi,
    fontSize: FontSize.label,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  confirmDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  confirmTotalLabel: {
    color: Colors.textHi,
    fontSize: FontSize.body,
    fontWeight: '700',
  },
  confirmTotalValue: {
    color: Colors.accent,
    fontSize: FontSize.body,
    fontWeight: '700',
  },
  confirmTerms: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    lineHeight: 18,
  },
  submitError: {
    color: Colors.danger,
    fontSize: FontSize.label,
    marginBottom: Spacing.xs,
  },
});
