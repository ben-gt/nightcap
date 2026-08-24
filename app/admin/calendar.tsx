import { useMemo, useState } from 'react';
import { StyleSheet, View, Text, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { useStore, selectHostBookings, selectMyProperties } from '@/store';
import { Booking } from '@/types';
import { buildListingColorMap } from '@/lib/calendar';
import WeekView from '@/components/admin/WeekView';
import MonthView from '@/components/admin/MonthView';
import { formatLongDate } from '@/lib/stays';
import { toDateStr } from '@/lib/availability';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

// ---------------------------------------------------------------------------
// Upcoming stays at the host's own properties. Default is a plain list in
// date order (what's next, top first) because that answers the 4pm question;
// Week and Month reuse the existing calendar components for people who think
// in grids. Only this host's bookings are ever shown.
// ---------------------------------------------------------------------------

type CalView = 'list' | 'week' | 'month';

const VIEWS: { key: CalView; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'list', label: 'Next up', icon: 'list' },
  { key: 'week', label: 'Week', icon: 'calendar-outline' },
  { key: 'month', label: 'Month', icon: 'grid-outline' },
];

const nextStatus: Record<string, Booking['status'] | null> = {
  pending: 'confirmed',
  confirmed: 'checked-in',
  'checked-in': 'completed',
  completed: null,
  cancelled: null,
};

const statusLabels: Record<string, string> = {
  pending: 'Waiting on you',
  confirmed: 'Reserved',
  'checked-in': 'Staying',
  completed: 'Done',
  cancelled: 'Cancelled',
};

export default function HostCalendarScreen() {
  const hostBookings = useStore(useShallow(selectHostBookings));
  const myProperties = useStore(useShallow(selectMyProperties));
  const listings = useStore((s) => s.listings);
  const updateBookingStatus = useStore((s) => s.updateBookingStatus);

  const [view, setView] = useState<CalView>('list');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const myPropertyIds = useMemo(() => new Set(myProperties.map((p) => p.id)), [myProperties]);
  const myListings = useMemo(
    () => listings.filter((l) => myPropertyIds.has(l.propertyId)),
    [listings, myPropertyIds]
  );
  const colorMap = useMemo(() => buildListingColorMap(myListings), [myListings]);

  const today = toDateStr(new Date());
  const listStays = useMemo(
    () =>
      hostBookings
        .filter((b) => b.status !== 'cancelled' && b.checkOut >= today)
        .sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
    [hostBookings, today]
  );

  const roomLabel = (b: Booking): string => {
    const l = myListings.find((x) => x.id === b.listingId);
    if (!l) return 'Room';
    return myProperties.length > 1 ? `${l.roomTypeName} · ${l.name}` : l.roomTypeName;
  };

  function StayCard({ b }: { b: Booking }) {
    const next = nextStatus[b.status];
    const color = colorMap.get(b.listingId) ?? Colors.accent;
    return (
      <View style={[styles.card, { borderLeftColor: color }]}>
        <View style={styles.cardHeader}>
          <Text style={styles.guestName}>{b.guestName}</Text>
          <Text style={styles.statusText}>{statusLabels[b.status] ?? b.status}</Text>
        </View>
        <Text style={styles.roomLine}>{roomLabel(b)}</Text>
        <Text style={styles.dates}>
          {formatLongDate(b.checkIn)} → {formatLongDate(b.checkOut)}
        </Text>
        <View style={styles.cardFooter}>
          <Text style={styles.price}>${b.totalPrice} · paid at the desk</Text>
          {next && (
            <Pressable
              style={({ pressed }) => [styles.advanceBtn, pressed && styles.advanceBtnPressed]}
              onPress={() => updateBookingStatus(b.id, next)}
              accessibilityRole="button"
            >
              <Text style={styles.advanceText}>
                {next === 'confirmed' ? 'Confirm' : next === 'checked-in' ? 'Guest arrived' : 'Checked out'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.toggleBar}>
        {VIEWS.map(({ key, label, icon }) => {
          const active = view === key;
          return (
            <Pressable
              key={key}
              style={[styles.toggleBtn, active && styles.toggleBtnActive]}
              onPress={() => setView(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={icon} size={16} color={active ? Colors.onAccent : Colors.textMid} />
              <Text style={[styles.toggleText, active && styles.toggleTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {selectedBooking && view === 'week' && (
        <View style={styles.detailOverlay}>
          <View style={styles.detailCard}>
            <StayCard b={selectedBooking} />
            <Pressable
              style={styles.closeDetail}
              onPress={() => setSelectedBooking(null)}
              accessibilityRole="button"
            >
              <Text style={styles.closeDetailText}>Close</Text>
            </Pressable>
          </View>
        </View>
      )}

      {view === 'list' && (
        <ScrollView contentContainerStyle={styles.list}>
          {listStays.length === 0 ? (
            <Text style={styles.empty}>No current or upcoming stays.</Text>
          ) : (
            listStays.map((b) => <StayCard key={b.id} b={b} />)
          )}
        </ScrollView>
      )}

      {view === 'week' && (
        <WeekView
          bookings={hostBookings}
          listings={myListings}
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          onSelectBooking={setSelectedBooking}
        />
      )}

      {view === 'month' && (
        <ScrollView>
          <MonthView
            bookings={hostBookings}
            listings={myListings}
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            onUpdateStatus={updateBookingStatus}
          />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  list: { padding: Spacing.md, paddingBottom: Spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },

  toggleBar: {
    flexDirection: 'row',
    margin: Spacing.md,
    marginBottom: 0,
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 3,
    maxWidth: 560,
    width: 'auto',
    alignSelf: 'stretch',
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    borderRadius: BorderRadius.sm,
  },
  toggleBtnActive: { backgroundColor: Colors.accent },
  toggleText: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  toggleTextActive: { color: Colors.onAccent },

  card: {
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderLeftWidth: 3,
    marginBottom: Spacing.sm,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  guestName: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '700', flexShrink: 1 },
  statusText: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  roomLine: { color: Colors.textMid, fontSize: FontSize.label, marginTop: 2 },
  dates: { color: Colors.textLo, fontSize: FontSize.label, marginTop: Spacing.xs },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    flexWrap: 'wrap',
  },
  price: { color: Colors.textMid, fontSize: FontSize.label, fontWeight: '600' },
  advanceBtn: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  advanceBtnPressed: { backgroundColor: Colors.accentMuted },
  advanceText: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700' },

  detailOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.overlay,
    zIndex: 10,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  detailCard: { backgroundColor: Colors.bg, borderRadius: BorderRadius.lg, padding: Spacing.md },
  closeDetail: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  closeDetailText: { color: Colors.accent, fontSize: FontSize.label, fontWeight: '700' },

  empty: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.xxl,
  },
});
