import { useState, useCallback } from 'react';
import { StyleSheet, View, Text, ScrollView, Pressable, Platform, Linking } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useStore, selectMyBooking } from '@/store';
import { deriveStayStatus, formatLongDate } from '@/lib/stays';
import { issueDoorCode } from '@/lib/doorCode';
import { DEMO_CODE_NOTICE, CODE_UNAVAILABLE_NOTICE } from '@/constants/lock';
import Button from '@/components/ui/Button';
import { Colors, FontSize, Spacing, BorderRadius, Shadows } from '@/constants/theme';

export default function ConfirmationScreen() {
  // `new=1` is set only by the reserve flow. In that mode the screen is
  // terminal: no back arrow (going "back" to the form invites a double
  // reservation) and a primary "View in your stays" action instead.
  const { id, new: isNewParam } = useLocalSearchParams<{ id: string; new?: string }>();
  const isNew = isNewParam === '1';
  const router = useRouter();
  const booking = useStore((s) => selectMyBooking(s, id));
  const listing = useStore((s) => s.listings.find((l) => l.id === booking?.listingId));
  const setBookingCode = useStore((s) => s.setBookingCode);
  const [codeCopied, setCodeCopied] = useState(false);
  const [codeRetrying, setCodeRetrying] = useState(false);
  const [codeRetryError, setCodeRetryError] = useState<string | null>(null);

  const copyCode = useCallback(async () => {
    if (!booking?.accessCode) return;
    await Clipboard.setStringAsync(booking.accessCode);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2500);
  }, [booking]);

  // Issuing failed at reserve time (or hasn't happened yet): ask the lock
  // service again. Codes only ever come from the server — never made up here.
  const retryCode = useCallback(async () => {
    if (!booking || codeRetrying) return;
    setCodeRetrying(true);
    setCodeRetryError(null);
    try {
      const issued = await issueDoorCode(booking);
      setBookingCode(booking.id, issued);
    } catch (e: any) {
      setCodeRetryError(e?.message ?? 'Could not get a door code. Please try again.');
    } finally {
      setCodeRetrying(false);
    }
  }, [booking, codeRetrying, setBookingCode]);

  const openDirections = useCallback(() => {
    if (!listing) return;
    const url = Platform.select({
      ios: `maps:0,0?q=${listing.latitude},${listing.longitude}`,
      android: `geo:0,0?q=${listing.latitude},${listing.longitude}(${encodeURIComponent(listing.name)})`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${listing.latitude},${listing.longitude}`,
    });
    Linking.openURL(url!);
  }, [listing]);

  if (!booking || !listing) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Your stay' }} />
        <View style={styles.notFound}>
          <Ionicons name="help-circle-outline" size={40} color={Colors.textLo} />
          <Text style={styles.notFoundTitle}>We couldn't find that stay</Text>
          <Text style={styles.errorText}>
            It may belong to a different account. Check you're signed in with the phone number or passkey you reserved with.
          </Text>
          <Button
            title="Go to your stays"
            variant="outline"
            onPress={() => router.replace('/(tabs)/bookings')}
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </View>
    );
  }

  const status = deriveStayStatus(booking);
  const isOver = status.key === 'completed' || status.key === 'cancelled';
  const heading = isNew
    ? 'Stay confirmed'
    : status.key === 'completed'
      ? 'Stay completed'
      : status.key === 'cancelled'
        ? 'Stay cancelled'
        : 'Your stay';
  const subheading = isNew
    ? `Your room at ${listing.name} is reserved. Pay when you arrive.`
    : status.detail;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: isNew ? 'Confirmed' : 'Stay details',
          headerBackVisible: !isNew,
          headerLeft: isNew ? () => null : undefined,
          gestureEnabled: !isNew,
        }}
      />

      {/* Status banner */}
      <View style={styles.successBanner} testID={isNew ? 'confirmation-new' : 'confirmation-detail'}>
        <View style={[styles.checkCircle, isOver && styles.checkCircleMuted]}>
          <Ionicons
            name={status.key === 'cancelled' ? 'close' : 'checkmark'}
            size={32}
            color={Colors.white}
          />
        </View>
        <Text style={styles.successTitle}>{heading}</Text>
        <Text style={styles.successSubtitle}>{subheading}</Text>
      </View>

      {/* Door code — the same code (and the same amber-outline styling) the Stays list uses.
          Deliberately not a solid accent slab so it reads as information, not as a second button. */}
      {!isOver && booking.accessCode && (
        <Pressable
          onPress={copyCode}
          style={styles.accessCard}
          testID="door-code-card"
          accessibilityRole="button"
          accessibilityLabel={`Your door code is ${booking.accessCode.split('').join(' ')}. Tap to copy.`}
        >
          <Text style={styles.accessLabel}>Your door code</Text>
          <Text style={styles.accessCode}>{booking.accessCode}</Text>
          <View style={styles.copyRow}>
            <Ionicons
              name={codeCopied ? 'checkmark-circle' : 'copy-outline'}
              size={16}
              color={Colors.accent}
            />
            <Text style={styles.copyText}>
              {codeCopied ? 'Copied' : 'Tap to copy'}
            </Text>
          </View>
          <Text style={styles.accessHint}>
            Enter it on the keypad at your door. It works from check-in until check-out, and you can always find it again under Stays.
          </Text>
          {booking.codeSimulated && (
            <View style={styles.demoNotice} testID="demo-code-notice">
              <Ionicons name="flask-outline" size={14} color={Colors.warning} />
              <Text style={styles.demoNoticeText}>{DEMO_CODE_NOTICE}</Text>
            </View>
          )}
        </Pressable>
      )}

      {/* Issuing failed: say so and offer a retry. The code always comes from
          the server's lock service — it is never invented or cached here. */}
      {!isOver && !booking.accessCode && (
        <View style={styles.codeUnavailableCard} testID="door-code-unavailable">
          <Text style={styles.accessLabel}>Your door code</Text>
          <Text style={styles.codeUnavailableText}>
            {CODE_UNAVAILABLE_NOTICE} We couldn't reach the lock service — your reservation
            is safe, try again in a moment.
          </Text>
          {codeRetryError && <Text style={styles.codeRetryError}>{codeRetryError}</Text>}
          <Button
            title={codeRetrying ? 'Getting your code…' : 'Get door code'}
            onPress={retryCode}
            loading={codeRetrying}
            variant="outline"
            style={{ marginTop: Spacing.sm, alignSelf: 'stretch' }}
          />
        </View>
      )}

      {isNew && (
        <Button
          title="View in your stays"
          onPress={() => router.replace('/(tabs)/bookings')}
          size="lg"
          style={styles.directionsButton}
        />
      )}

      {!isOver && (
        <Button
          title="Get directions"
          onPress={openDirections}
          variant={isNew ? 'outline' : 'primary'}
          size="lg"
          style={styles.directionsButton}
        />
      )}

      {/* Stay details */}
      <View style={styles.detailsCard}>
        <Text style={styles.cardTitle}>Stay details</Text>
        <DetailRow label="Property" value={listing.name} />
        <DetailRow label="Address" value={listing.address} />
        <DetailRow label="Check-in" value={formatLongDate(booking.checkIn)} />
        <DetailRow label="Check-out" value={formatLongDate(booking.checkOut)} />
        <DetailRow label="Status" value={status.label} />
        <View style={styles.divider} />
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>{isOver ? 'Total' : 'Total due at property'}</Text>
          <Text style={styles.totalValue}>${booking.totalPrice} AUD</Text>
        </View>
        {!isOver && (
          <Text style={styles.payAtPropertyNote}>
            Pay the property directly when you arrive. Nothing has been charged.
          </Text>
        )}
      </View>

      {/* Guest details */}
      <View style={styles.detailsCard}>
        <Text style={styles.cardTitle}>Guest details</Text>
        <DetailRow label="Name" value={booking.guestName} />
        <DetailRow label="Email" value={booking.guestEmail} />
        <DetailRow label="Phone" value={booking.guestPhone} />
      </View>

      {/* ID notice */}
      {!isOver && (
        <View style={styles.idNote}>
          <Ionicons name="shield-checkmark-outline" size={16} color={Colors.warning} style={{ marginRight: 8 }} />
          <Text style={styles.idNoteText}>
            Have a valid photo ID ready at check-in — local short-stay rules require it.
          </Text>
        </View>
      )}

      {isNew ? (
        <Button
          title="Back to Explore"
          onPress={() => router.replace('/')}
          variant="ghost"
          size="lg"
        />
      ) : (
        <Button
          title="Back to your stays"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/bookings'))}
          variant="outline"
          size="lg"
        />
      )}
    </ScrollView>
  );
}

/** Key/value row: fixed label column, value left-aligned so multi-line values (addresses) scan cleanly. */
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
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
    lineHeight: 24,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  notFoundTitle: {
    color: Colors.text,
    fontSize: FontSize.h1,
    fontWeight: '700',
    textAlign: 'center',
  },
  checkCircleMuted: {
    backgroundColor: Colors.textLo,
  },
  successBanner: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  checkCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
    ...Shadows.md,
  },
  successTitle: {
    color: Colors.text,
    fontSize: FontSize.xxl,
    fontWeight: '700',
    marginBottom: Spacing.xs,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  successSubtitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: Spacing.md,
  },
  accessCard: {
    backgroundColor: Colors.accentMuted,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    ...Shadows.md,
  },
  accessLabel: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    fontWeight: '600',
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  accessCode: {
    color: Colors.accent,
    fontSize: 52,
    fontWeight: '700',
    letterSpacing: 14,
    marginBottom: Spacing.sm,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
    backgroundColor: 'rgba(232,165,48,0.14)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 36,
    borderRadius: BorderRadius.full,
  },
  copyText: {
    color: Colors.accent,
    fontSize: FontSize.sm,
    fontWeight: '600',
  },
  accessHint: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    textAlign: 'center',
    lineHeight: 18,
  },
  // Demo-code notice: shown only while the simulated lock driver issues codes
  // (booking.codeSimulated). Warning-toned so it cannot be read as decoration.
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.warning,
    backgroundColor: 'rgba(251,191,36,0.10)',
  },
  demoNoticeText: {
    color: Colors.warning,
    fontSize: FontSize.small,
    fontWeight: '600',
    lineHeight: 18,
    flexShrink: 1,
  },
  codeUnavailableCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  codeUnavailableText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  codeRetryError: {
    color: Colors.danger,
    fontSize: FontSize.sm,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },
  directionsButton: {
    marginBottom: Spacing.lg,
  },
  detailsCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: FontSize.lg,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    gap: Spacing.md,
  },
  detailLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    width: 84,
    flexShrink: 0,
  },
  detailValue: {
    color: Colors.text,
    fontSize: FontSize.sm,
    lineHeight: 20,
    fontWeight: '600',
    flex: 1,
    textAlign: 'left',
  },
  totalValue: {
    color: Colors.accent,
    fontSize: FontSize.md,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginVertical: Spacing.sm,
  },
  payAtPropertyNote: {
    color: Colors.textMuted,
    fontSize: FontSize.small,
    lineHeight: 18,
    marginTop: Spacing.xs,
  },
  idNote: {
    backgroundColor: Colors.surfaceLight,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderLeftWidth: 3,
    borderLeftColor: Colors.warning,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  idNoteText: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
    lineHeight: 20,
    flex: 1,
  },
});
