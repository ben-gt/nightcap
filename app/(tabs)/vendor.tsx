import { useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, Pressable, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { useStore, selectMyProperties, selectHostBookings, selectIsHost } from '@/store';
import { Booking, Property } from '@/types';
import Button from '@/components/ui/Button';
import { toDateStr } from '@/lib/availability';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';

// ---------------------------------------------------------------------------
// The host's home screen: what they open at 4pm. Tonight's arrivals, who is
// already staying, who leaves in the morning — real bookings only, with the
// door-code state stated honestly per stay. Everything else (prices, closed
// dates, calendar, money) is one big labelled tap away.
// ---------------------------------------------------------------------------

function formatArrival(checkInTime: string): string {
  if (checkInTime === '24/7') return 'any time';
  const [h] = checkInTime.split(':').map(Number);
  if (Number.isNaN(h)) return checkInTime;
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `from ${hour12}${h >= 12 ? 'pm' : 'am'}`;
}

export default function HostScreen() {
  const router = useRouter();
  const user = useStore((s) => s.user);
  const isHost = useStore(selectIsHost);
  const myProperties = useStore(useShallow(selectMyProperties));
  const hostBookings = useStore(useShallow(selectHostBookings));

  const today = toDateStr(new Date());

  const active = useMemo(
    () => hostBookings.filter((b) => b.status !== 'cancelled'),
    [hostBookings]
  );
  const arriving = active.filter((b) => b.checkIn === today);
  const staying = active.filter((b) => b.checkIn < today && b.checkOut > today);
  const leaving = active.filter((b) => b.checkOut === today);
  const toCollectTonight = arriving.reduce((sum, b) => sum + b.totalPrice, 0);

  // ── Not a host (vendor role with no property, or a direct visit) ──
  if (!user || !isHost) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.funnelContent}>
        <Ionicons name="home-outline" size={44} color={Colors.accent} />
        <Text style={styles.funnelTitle}>Put your place on Roadside Rooms</Text>
        <Text style={styles.funnelCopy}>
          Takes a few minutes on your phone. Guests reserve through the app and pay you at the
          property — Nightcap never holds your money.
        </Text>
        <Button
          title="List your place"
          size="lg"
          onPress={() => router.push('/admin/new')}
          style={{ alignSelf: 'stretch', marginTop: Spacing.lg }}
        />
      </ScrollView>
    );
  }

  const roomLabel = (b: Booking): string => {
    const prop = myProperties.find((p) => p.id === (b.propertyId ?? b.listingId.split('-')[0]));
    const rt = prop?.roomTypes.find(
      (r) => r.id === (b.roomTypeId ?? b.listingId.split('-').slice(1).join('-'))
    );
    const room = rt?.name ?? 'Room';
    return myProperties.length > 1 && prop ? `${room} · ${prop.name}` : room;
  };

  const arrivalWindow = (b: Booking): string => {
    const prop = myProperties.find((p) => p.id === (b.propertyId ?? b.listingId.split('-')[0]));
    return formatArrival(prop?.checkInTime ?? '24/7');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.todayLine}>
        {new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}
      </Text>
      <Text style={styles.title}>Tonight</Text>

      {arriving.length === 0 && staying.length === 0 && leaving.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="moon-outline" size={28} color={Colors.textLo} />
          <Text style={styles.emptyText}>No guests tonight — nothing to prepare.</Text>
        </View>
      ) : (
        <>
          {arriving.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  Arriving ({arriving.length})
                </Text>
                <Text style={styles.collectLine} testID="collect-tonight">
                  Collect ${toCollectTonight} at the desk
                </Text>
              </View>
              {arriving.map((b) => (
                <StayCard
                  key={b.id}
                  booking={b}
                  room={roomLabel(b)}
                  line={`Arrives ${arrivalWindow(b)} · pays $${b.totalPrice} on arrival`}
                />
              ))}
            </>
          )}

          {staying.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Staying ({staying.length})</Text>
              {staying.map((b) => (
                <StayCard
                  key={b.id}
                  booking={b}
                  room={roomLabel(b)}
                  line={`Checks out ${new Date(b.checkOut + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}`}
                />
              ))}
            </>
          )}

          {leaving.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Leaving today ({leaving.length})</Text>
              {leaving.map((b) => (
                <StayCard key={b.id} booking={b} room={roomLabel(b)} line="Checks out this morning" />
              ))}
            </>
          )}
        </>
      )}

      {/* ── Big labelled doors to everything else ── */}
      <Text style={[styles.sectionTitle, { marginTop: Spacing.lg }]}>Your place</Text>
      {myProperties.map((p) => (
        <HostNavRow
          key={p.id}
          icon="pricetag-outline"
          label={myProperties.length > 1 ? p.name : 'Prices, rooms & closed dates'}
          sub={myProperties.length > 1 ? 'Prices, rooms & closed dates' : p.name}
          onPress={() => router.push(`/admin/property/${p.id}`)}
          testID={`property-row-${p.id}`}
        />
      ))}
      <HostNavRow
        icon="calendar-outline"
        label="Calendar"
        sub="All upcoming stays"
        onPress={() => router.push('/admin/calendar')}
      />
      <HostNavRow
        icon="cash-outline"
        label="Money"
        sub="What guests pay you, and commission"
        onPress={() => router.push('/admin/money')}
      />
      <HostNavRow
        icon="add-circle-outline"
        label="List another place"
        sub="A few minutes, phone-friendly"
        onPress={() => router.push('/admin/new')}
      />
    </ScrollView>
  );
}

function StayCard({ booking, room, line }: { booking: Booking; room: string; line: string }) {
  const phone = booking.guestPhone.trim();
  return (
    <View style={styles.stayCard} testID={`stay-${booking.id}`}>
      <View style={styles.stayInfo}>
        <Text style={styles.stayGuest}>{booking.guestName}</Text>
        <Text style={styles.stayRoom}>{room}</Text>
        <Text style={styles.stayLine}>{line}</Text>
        <Text style={styles.stayCode}>
          {booking.accessCode
            ? booking.codeSimulated
              ? `Demo door code ${booking.accessCode} — no lock connected, hand over keys`
              : `Door code ${booking.accessCode}`
            : 'No door code issued yet'}
        </Text>
      </View>
      {!!phone && (
        <Pressable
          style={({ pressed }) => [styles.callBtn, pressed && styles.callBtnPressed]}
          onPress={() => Linking.openURL(`tel:${phone.replace(/\s+/g, '')}`)}
          accessibilityRole="button"
          accessibilityLabel={`Call ${booking.guestName}`}
        >
          <Ionicons name="call" size={20} color={Colors.accent} />
          <Text style={styles.callBtnText}>Call</Text>
        </Pressable>
      )}
    </View>
  );
}

function HostNavRow({
  icon,
  label,
  sub,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.navRow, pressed && styles.navRowPressed]}
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
    >
      <Ionicons name={icon} size={26} color={Colors.accent} />
      <View style={styles.navRowText}>
        <Text style={styles.navRowLabel}>{label}</Text>
        <Text style={styles.navRowSub}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={Colors.textLo} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  content: { padding: Spacing.md, paddingBottom: Spacing.xxl, maxWidth: 560, width: '100%', alignSelf: 'center' },

  funnelContent: {
    padding: Spacing.xl,
    paddingTop: Spacing.xxl,
    alignItems: 'center',
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  funnelTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  funnelCopy: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: Spacing.sm,
  },

  todayLine: { color: Colors.textLo, fontSize: FontSize.label, marginTop: Spacing.sm },
  title: { color: Colors.textHi, fontSize: FontSize.displayLg, fontWeight: '700', marginBottom: Spacing.md },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  sectionTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  collectLine: { color: Colors.success, fontSize: FontSize.label, fontWeight: '700' },

  emptyCard: {
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
  },
  emptyText: { color: Colors.textMid, fontSize: FontSize.body, textAlign: 'center' },

  stayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  stayInfo: { flex: 1 },
  stayGuest: { color: Colors.textHi, fontSize: FontSize.h2, fontWeight: '700' },
  stayRoom: { color: Colors.textMid, fontSize: FontSize.body, marginTop: 1 },
  stayLine: { color: Colors.textMid, fontSize: FontSize.label, marginTop: Spacing.xs },
  stayCode: { color: Colors.textLo, fontSize: FontSize.label, lineHeight: 20, marginTop: Spacing.xs },
  callBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
    minHeight: 56,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    gap: 2,
  },
  callBtnPressed: { backgroundColor: Colors.accentMuted },
  callBtnText: { color: Colors.accent, fontSize: FontSize.small, fontWeight: '700' },

  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    minHeight: 72,
    marginBottom: Spacing.sm,
  },
  navRowPressed: { backgroundColor: Colors.bgElevatedHi },
  navRowText: { flex: 1 },
  navRowLabel: { color: Colors.textHi, fontSize: FontSize.body, fontWeight: '700' },
  navRowSub: { color: Colors.textLo, fontSize: FontSize.label, marginTop: 1 },
});
