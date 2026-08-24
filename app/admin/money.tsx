import { useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { useStore, selectHostBookings, selectMyProperties } from '@/store';
import { Booking } from '@/types';
import { toDateStr } from '@/lib/availability';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

// ---------------------------------------------------------------------------
// The money view — the INVERSE of a payout screen, because that is the real
// commercial model: guests pay the HOST at the property; Nightcap never holds
// the money and never pays anything out. So this shows (a) what guests have
// paid / will pay the host, derived from actual bookings in the store, and
// (b) commission owed to Nightcap — which is not configured yet, and says so
// instead of inventing a rate. No sample charts, no fabricated trends.
// ---------------------------------------------------------------------------

function money(n: number): string {
  return `$${n.toLocaleString('en-AU')}`;
}

export default function MoneyScreen() {
  const hostBookings = useStore(useShallow(selectHostBookings));
  const myProperties = useStore(useShallow(selectMyProperties));

  const today = toDateStr(new Date());

  const { completed, current, upcoming } = useMemo(() => {
    const active = hostBookings.filter((b) => b.status !== 'cancelled');
    const completed = active.filter((b) => b.checkOut <= today || b.status === 'completed');
    const current = active.filter(
      (b) => b.checkIn <= today && b.checkOut > today && b.status !== 'completed'
    );
    const upcoming = active.filter((b) => b.checkIn > today && b.status !== 'completed');
    return { completed, current, upcoming };
  }, [hostBookings, today]);

  const sum = (list: Booking[]) => list.reduce((s, b) => s + b.totalPrice, 0);

  const propertyName = (b: Booking): string => {
    const prop = myProperties.find((p) => p.id === (b.propertyId ?? b.listingId.split('-')[0]));
    return prop?.name ?? 'Your property';
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Money</Text>
      <Text style={styles.explainer}>
        Guests pay you at the property — Nightcap never touches the money. Everything below is
        added up from your actual reservations.
      </Text>

      <View style={styles.bigCard}>
        <Text style={styles.bigLabel}>Completed stays — paid to you at the desk</Text>
        <Text style={styles.bigValue} testID="money-completed">
          {money(sum(completed))}
        </Text>
        <Text style={styles.bigSub}>
          {completed.length === 0
            ? 'No completed stays yet'
            : `${completed.length} ${completed.length === 1 ? 'stay' : 'stays'} checked out`}
        </Text>
      </View>

      <View style={styles.rowCards}>
        <View style={styles.smallCard}>
          <Text style={styles.smallLabel}>Staying now</Text>
          <Text style={styles.smallValue} testID="money-current">
            {money(sum(current))}
          </Text>
          <Text style={styles.smallSub}>
            {current.length} {current.length === 1 ? 'stay' : 'stays'}
          </Text>
        </View>
        <View style={styles.smallCard}>
          <Text style={styles.smallLabel}>Reserved ahead</Text>
          <Text style={styles.smallValue} testID="money-upcoming">
            {money(sum(upcoming))}
          </Text>
          <Text style={styles.smallSub}>
            {upcoming.length} {upcoming.length === 1 ? 'stay' : 'stays'} · collect at check-in
          </Text>
        </View>
      </View>

      {/* Commission — the truth: not configured yet. */}
      <View style={styles.commissionCard} testID="commission-card">
        <View style={styles.commissionHeader}>
          <Ionicons name="receipt-outline" size={20} color={Colors.textMid} />
          <Text style={styles.commissionTitle}>Commission owed to Nightcap</Text>
        </View>
        <Text style={styles.commissionValue}>Not set up yet</Text>
        <Text style={styles.commissionCopy}>
          A commission rate hasn’t been configured for your{' '}
          {myProperties.length === 1 ? 'property' : 'properties'}, so nothing is owed on these
          stays and there is no invoice. When commission starts, it will be worked out from the
          completed stays above and shown here first — never taken from guests.
        </Text>
      </View>

      {completed.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Completed stays</Text>
          {completed.map((b) => (
            <StayRow key={b.id} booking={b} property={propertyName(b)} />
          ))}
        </>
      )}
      {upcoming.length + current.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Still to collect</Text>
          {[...current, ...upcoming].map((b) => (
            <StayRow key={b.id} booking={b} property={propertyName(b)} />
          ))}
        </>
      )}
    </ScrollView>
  );
}

function StayRow({ booking, property }: { booking: Booking; property: string }) {
  return (
    <View style={styles.stayRow}>
      <View style={styles.stayInfo}>
        <Text style={styles.stayGuest}>{booking.guestName}</Text>
        <Text style={styles.stayMeta}>
          {property} · {booking.checkIn} → {booking.checkOut}
        </Text>
      </View>
      <Text style={styles.stayAmount}>{money(booking.totalPrice)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.md, paddingBottom: Spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },

  title: { color: Colors.textHi, fontSize: FontSize.h1, fontWeight: '700', marginTop: Spacing.sm },
  explainer: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    lineHeight: 20,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },

  bigCard: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  bigLabel: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  bigValue: { color: Colors.success, fontSize: FontSize.hero, fontWeight: '700', marginTop: Spacing.xs },
  bigSub: { color: Colors.textLo, fontSize: FontSize.label, marginTop: Spacing.xs },

  rowCards: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  smallCard: {
    flex: 1,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  smallLabel: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  smallValue: { color: Colors.textHi, fontSize: FontSize.h1, fontWeight: '700', marginTop: Spacing.xs },
  smallSub: { color: Colors.textLo, fontSize: FontSize.small, marginTop: Spacing.xs, lineHeight: 18 },

  commissionCard: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  commissionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  commissionTitle: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '700' },
  commissionValue: { color: Colors.textMid, fontSize: FontSize.h2, fontWeight: '700', marginTop: Spacing.sm },
  commissionCopy: { color: Colors.textLo, fontSize: FontSize.label, lineHeight: 20, marginTop: Spacing.xs },

  sectionTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  stayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  stayInfo: { flex: 1 },
  stayGuest: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '600' },
  stayMeta: { color: Colors.textLo, fontSize: FontSize.small, marginTop: 1 },
  stayAmount: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '700' },
});
