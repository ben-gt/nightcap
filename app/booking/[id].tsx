import { useMemo, useState } from 'react';
import { StyleSheet, View, Text, ScrollView, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '@/store';
import { useAuth } from '@/contexts/auth';
import { issueDoorCode } from '@/lib/doorCode';
import { BookingFormData } from '@/types';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import DateSelector from '@/components/DateSelector';
import AuthGate from '@/components/AuthGate';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

export default function BookingScreen() {
  return (
    <AuthGate
      icon="key"
      title="Sign in to reserve"
      message="Reserving takes under a minute. Sign in with your phone or a passkey and we'll bring you straight back to this room."
      showBack
    >
      <BookingContent />
    </AuthGate>
  );
}

type Field = keyof BookingFormData;

const REQUIRED_LABELS: Record<Field, string> = {
  guestPhone: 'phone number',
  guestName: 'name',
  guestEmail: 'email',
  checkIn: 'check-in date',
  checkOut: 'check-out date',
};

/** Pure validation — the form is submittable only when this returns no errors. */
function validateForm(form: BookingFormData): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  const digits = form.guestPhone.replace(/\D/g, '');
  if (!form.guestPhone.trim()) e.guestPhone = 'Enter a phone number so the property can reach you.';
  else if (digits.length < 8) e.guestPhone = 'That phone number looks too short. Include the area code.';
  if (!form.guestName.trim()) e.guestName = 'Enter the name the property should expect.';
  if (!form.guestEmail.trim()) e.guestEmail = 'Enter an email so we can send your stay details.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.guestEmail.trim())) e.guestEmail = 'Check the email address — it should look like name@example.com.';
  if (new Date(form.checkOut) <= new Date(form.checkIn)) e.checkOut = 'Check-out must be at least one night after check-in.';
  return e;
}

function BookingContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const listing = useStore((s) => s.listings.find((l) => l.id === id));
  const user = useStore((s) => s.user);
  const addBooking = useStore((s) => s.addBooking);
  const setBookingCode = useStore((s) => s.setBookingCode);

  const today = new Date().toISOString().split('T')[0];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

  const [form, setForm] = useState<BookingFormData>({
    checkIn: today,
    checkOut: tomorrow,
    guestName: user?.name ?? '',
    guestEmail: user?.email ?? '',
    guestPhone: user?.phone ?? '',
  });
  // Errors only appear for fields the user has touched (or after a submit
  // attempt) so the form doesn't open covered in red, but the CTA is disabled
  // from the start until everything required is filled in.
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [attempted, setAttempted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const allErrors = useMemo(() => validateForm(form), [form]);
  const isValid = Object.keys(allErrors).length === 0;
  const visible = (field: Field) => (touched[field] || attempted ? allErrors[field] : undefined);
  const touch = (field: Field) => setTouched((t) => (t[field] ? t : { ...t, [field]: true }));
  const missing = (Object.keys(allErrors) as Field[]).map((f) => REQUIRED_LABELS[f]);

  if (!listing) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>
          We couldn't find that room — it may no longer be listed.
        </Text>
        <Button
          title="Browse all stays"
          variant="outline"
          onPress={() => router.replace('/(tabs)/listings')}
          style={{ alignSelf: 'center', marginTop: Spacing.md }}
        />
      </View>
    );
  }

  const nights = Math.max(
    1,
    Math.ceil((new Date(form.checkOut).getTime() - new Date(form.checkIn).getTime()) / 86400000)
  );
  const total = listing.pricePerNight * nights;

  async function handleReserve() {
    setAttempted(true);
    if (!isValid) return;
    setSubmitError(null);
    setLoading(true);
    try {
      // No payment is taken here: the reservation is written to the (persisted)
      // booking store and the guest pays the property on arrival.
      const booking = addBooking(form, listing!);
      // Ask the server's lock service for the door code. If it fails the stay
      // still stands — the confirmation shows "code not available yet" with a
      // retry instead of inventing a code client-side.
      try {
        const issued = await issueDoorCode(booking);
        setBookingCode(booking.id, issued);
      } catch (codeError) {
        console.warn('Door code could not be issued yet:', codeError);
      }
      // `new=1` makes the confirmation terminal (no back arrow to this form).
      router.replace(`/confirmation/${booking.id}?new=1`);
    } catch (e: any) {
      setSubmitError(e?.message ?? 'Could not save your reservation. Please try again.');
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.content}>
        {/* Listing summary with image */}
        <View style={styles.summaryCard}>
          <Image source={{ uri: listing.images[0] }} style={styles.summaryImage} resizeMode="cover" />
          <View style={styles.summaryInfo}>
            <Text style={styles.listingName} numberOfLines={1}>{listing.name}</Text>
            <Text style={styles.listingAddress} numberOfLines={1}>{listing.address}</Text>
            <View style={styles.summaryMeta}>
              <Text style={styles.summaryPrice}>${listing.pricePerNight}/night</Text>
            </View>
          </View>
        </View>

        {/* Date selector with Tonight/Tomorrow presets */}
        <DateSelector
          checkIn={form.checkIn}
          checkOut={form.checkOut}
          onChangeCheckIn={(v) => setForm((f) => ({ ...f, checkIn: v }))}
          onChangeCheckOut={(v) => setForm((f) => ({ ...f, checkOut: v }))}
          error={allErrors.checkOut}
        />

        {/* Guest details */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your details</Text>
          <Text style={styles.requiredLegend}>
            <Text style={styles.requiredStar}>*</Text> Required
          </Text>
        </View>

        <Input
          label="Phone"
          required
          value={form.guestPhone}
          onChangeText={(v) => setForm((f) => ({ ...f, guestPhone: v }))}
          onBlur={() => touch('guestPhone')}
          placeholder="e.g. 0412 345 678"
          error={visible('guestPhone')}
          keyboardType="phone-pad"
          icon={<Ionicons name="call-outline" size={18} color={Colors.textLo} />}
        />
        <Input
          label="Full name"
          required
          value={form.guestName}
          onChangeText={(v) => setForm((f) => ({ ...f, guestName: v }))}
          onBlur={() => touch('guestName')}
          placeholder="e.g. Dave Mitchell"
          error={visible('guestName')}
          autoCapitalize="words"
          icon={<Ionicons name="person-outline" size={18} color={Colors.textLo} />}
        />
        <Input
          label="Email"
          required
          value={form.guestEmail}
          onChangeText={(v) => setForm((f) => ({ ...f, guestEmail: v }))}
          onBlur={() => touch('guestEmail')}
          placeholder="e.g. dave@email.com"
          error={visible('guestEmail')}
          keyboardType="email-address"
          autoCapitalize="none"
          icon={<Ionicons name="mail-outline" size={18} color={Colors.textLo} />}
        />

        {/* Price summary */}
        <View style={styles.totalCard}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              ${listing.pricePerNight} x {nights} night{nights > 1 ? 's' : ''}
            </Text>
            <Text style={styles.totalValue}>${total}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabelBold}>Total due at property</Text>
            <Text style={styles.totalValueBold}>${total} AUD</Text>
          </View>
        </View>

        <View style={styles.payAtPropertyNote}>
          <Ionicons name="storefront-outline" size={14} color={Colors.textLo} style={{ marginRight: 8 }} />
          <Text style={styles.payAtPropertyNoteText}>
            No card needed to reserve. You pay the property directly when you arrive.
          </Text>
        </View>

        {submitError && <Text style={styles.submitError}>{submitError}</Text>}

        <Button
          title="Reserve — pay at property"
          onPress={handleReserve}
          loading={loading}
          disabled={!isValid}
          size="lg"
        />
        {!isValid && (
          <Text style={styles.ctaHint} testID="reserve-cta-hint">
            Add your {missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`} to reserve.
          </Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  errorText: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
    textAlign: 'center',
    marginTop: Spacing.xxl,
  },
  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  summaryImage: {
    width: 90,
    height: 90,
  },
  summaryInfo: {
    flex: 1,
    padding: Spacing.md,
    justifyContent: 'center',
  },
  listingName: {
    color: Colors.text,
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  listingAddress: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  summaryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  summaryPrice: {
    color: Colors.accent,
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    color: Colors.text,
    fontSize: FontSize.lg,
    fontWeight: '700',
  },
  requiredLegend: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
  },
  requiredStar: {
    color: Colors.accent,
    fontWeight: '700',
  },
  ctaHint: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  totalCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
  },
  totalLabel: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
  },
  totalValue: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
  },
  totalLabelBold: {
    color: Colors.text,
    fontSize: FontSize.lg,
    fontWeight: '700',
  },
  totalValueBold: {
    color: Colors.accent,
    fontSize: FontSize.lg,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.sm,
  },
  payAtPropertyNote: {
    backgroundColor: Colors.surfaceLight,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
  },
  payAtPropertyNoteText: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    flex: 1,
  },
  submitError: {
    color: Colors.danger,
    fontSize: FontSize.sm,
    marginBottom: Spacing.md,
  },
});
