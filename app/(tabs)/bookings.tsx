import {
  StyleSheet,
  View,
  SectionList,
  Text,
  Pressable,
  Image,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useShallow } from 'zustand/react/shallow';
import { useStore, selectMyBookings } from '@/store';
import AuthGate from '@/components/AuthGate';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';
import { Booking, Listing } from '@/types';
import { DEMO_CODE_NOTICE, CODE_UNAVAILABLE_NOTICE } from '@/constants/lock';
import {
  StayPhase,
  StayStatusKey,
  deriveStayStatus,
  nightCount,
  startOfToday,
  stayPhase,
  toLocalDate,
} from '@/lib/stays';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SECTION_TITLES: Record<StayPhase, string> = {
  current: 'Now',
  upcoming: 'Upcoming',
  past: 'Past',
};

const statusColors: Record<StayStatusKey, string> = {
  'check-in-today': Colors.accent,
  staying: Colors.accent,
  'check-out-today': Colors.accent,
  upcoming: Colors.success,
  pending: Colors.warning,
  completed: Colors.textLo,
  cancelled: Colors.danger,
};

/** Badge fills are the semantic tokens, which are light in dark mode and dark in light mode — onAccent is the matching ink for both. */
function badgeTextColor(_bg: string): string {
  return Colors.onAccent;
}

function formatDate(dateStr: string): {
  weekday: string;
  day: string;
  month: string;
} {
  const d = toLocalDate(dateStr);
  const weekday = d.toLocaleDateString('en-AU', { weekday: 'short' });
  const day = d.getDate().toString();
  const month = d.toLocaleDateString('en-AU', { month: 'short' });
  return { weekday, day, month };
}

function openDirections(listing: Listing) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${listing.latitude},${listing.longitude}`;
  Linking.openURL(url);
}

function friendlyType(type: string): string {
  const labels: Record<string, string> = {
    cabin: 'Cabin', motel: 'Motel', pod: 'Sleep Pod',
    'rv-park': 'RV Park', lodge: 'Lodge', campground: 'Campground',
  };
  return labels[type] || type.charAt(0).toUpperCase() + type.slice(1);
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function StaysScreen() {
  // Stays belong to an account, so there is nothing to show while signed out.
  return (
    <AuthGate
      icon="bed"
      title="Sign in to see your stays"
      message="Your reservations, directions and door codes live here. Sign in with your phone or a passkey and they'll be waiting."
    >
      <MyStays />
    </AuthGate>
  );
}

function MyStays() {
  const router = useRouter();
  // Only the signed-in user's reservations — never another account's.
  const bookings = useStore(useShallow(selectMyBookings));
  const listings = useStore((s) => s.listings);

  const sections = useMemo(() => {
    const today = startOfToday();

    const buckets: Record<StayPhase, Booking[]> = {
      current: [],
      upcoming: [],
      past: [],
    };

    for (const b of bookings) {
      buckets[stayPhase(b, today)].push(b);
    }

    // Sort upcoming by soonest first, past by most recent first
    buckets.upcoming.sort(
      (a, b) =>
        toLocalDate(a.checkIn).getTime() - toLocalDate(b.checkIn).getTime(),
    );
    buckets.past.sort(
      (a, b) =>
        toLocalDate(b.checkOut).getTime() - toLocalDate(a.checkOut).getTime(),
    );

    const order: StayPhase[] = ['current', 'upcoming', 'past'];
    return order
      .filter((key) => buckets[key].length > 0)
      .map((key) => ({ title: SECTION_TITLES[key], phase: key, data: buckets[key] }));
  }, [bookings]);

  // -----------------------------------------------------------------------
  // Empty state
  // -----------------------------------------------------------------------
  if (bookings.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>No stays yet</Text>
          <Text style={styles.emptyText}>
            Reserve a room and it will show up here with directions and your door code.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.emptyCta,
              pressed && styles.emptyCtaPressed,
            ]}
            onPress={() => router.push('/(tabs)/listings')}
          >
            <Text style={styles.emptyCtaText}>Browse all stays</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // -----------------------------------------------------------------------
  // List
  // -----------------------------------------------------------------------
  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={<Text style={styles.screenTitle}>Your stays</Text>}
        renderSectionHeader={({ section: { title } }) => (
          <Text style={styles.sectionTitle}>{title}</Text>
        )}
        renderItem={({ item, section }) => {
          const listing = listings.find((l) => l.id === item.listingId);
          const checkIn = formatDate(item.checkIn);
          const checkOut = formatDate(item.checkOut);
          const nights = nightCount(item.checkIn, item.checkOut);
          const isCurrent = section.phase === 'current';
          const isPast = section.phase === 'past';
          const status = deriveStayStatus(item);
          const badgeBg = statusColors[status.key];
          // One mental model: the door code shown on the confirmation is the
          // same code shown here. It is hidden once a stay is over or cancelled.
          const showCode = status.key !== 'completed' && status.key !== 'cancelled';

          return (
            <Pressable
              style={({ pressed }) => [
                styles.card,
                isCurrent && styles.cardCurrent,
                pressed && styles.pressed,
              ]}
              onPress={() => router.push(`/confirmation/${item.id}`)}
              testID={`stay-card-${section.phase}`}
            >
              {listing?.images[0] && (
                <Image
                  source={{ uri: listing.images[0] }}
                  style={styles.heroImage}
                  resizeMode="cover"
                />
              )}

              <View style={styles.cardBody}>
                {/* Header: name + badge */}
                <View style={styles.cardHeader}>
                  <View style={styles.nameRow}>
                    <Text style={styles.listingName} numberOfLines={1}>
                      {listing?.name ?? 'Unknown'}
                    </Text>
                    {listing && (
                      <Text style={styles.listingType}>
                        {friendlyType(listing.type)}
                        {listing.roomTypeName ? ` · ${listing.roomTypeName}` : ''}
                      </Text>
                    )}
                  </View>
                  <View
                    style={[styles.statusBadge, { backgroundColor: badgeBg }]}
                    testID={`stay-status-${section.phase}`}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: badgeTextColor(badgeBg) },
                      ]}
                    >
                      {status.label}
                    </Text>
                  </View>
                </View>
                <Text style={styles.statusDetail}>{status.detail}</Text>

                {/* Dates row */}
                <View style={styles.datesRow}>
                  <View style={styles.dateBlock}>
                    <Text style={styles.dateLabel}>CHECK-IN</Text>
                    <Text style={styles.dateDay}>{checkIn.day}</Text>
                    <Text style={styles.dateMonth}>
                      {checkIn.month} {checkIn.weekday}
                    </Text>
                  </View>

                  <View style={styles.datesConnector}>
                    <View style={styles.connectorLine} />
                    <View style={styles.nightsChip}>
                      <Text style={styles.nightsLabel}>
                        {nights} {nights === 1 ? 'night' : 'nights'}
                      </Text>
                    </View>
                    <View style={styles.connectorLine} />
                  </View>

                  <View style={[styles.dateBlock, styles.dateBlockEnd]}>
                    <Text style={styles.dateLabel}>CHECK-OUT</Text>
                    <Text style={styles.dateDay}>{checkOut.day}</Text>
                    <Text style={styles.dateMonth}>
                      {checkOut.month} {checkOut.weekday}
                    </Text>
                  </View>
                </View>

                {/* Door code — same code the confirmation shows */}
                {showCode &&
                  (item.accessCode ? (
                    <View>
                      <View style={[styles.codeStrip, status.codeActive && styles.codeStripActive]}>
                        <Ionicons
                          name="keypad-outline"
                          size={18}
                          color={status.codeActive ? Colors.accent : Colors.textMid}
                        />
                        <View style={styles.codeTextCol}>
                          <Text style={styles.codeLabel}>DOOR CODE</Text>
                          <Text style={styles.codeHint}>
                            {status.codeActive
                              ? 'Enter it on the keypad at your door'
                              : 'Works from check-in until check-out'}
                          </Text>
                        </View>
                        <Text style={[styles.codeValue, status.codeActive && styles.codeValueActive]}>
                          {item.accessCode}
                        </Text>
                      </View>
                      {/* Simulated-driver codes are labelled, everywhere, always.
                          Driven by the flag on the record: it disappears by itself
                          once a real lock driver issues the code. */}
                      {item.codeSimulated && (
                        <View style={styles.demoNotice} testID="demo-code-notice">
                          <Ionicons name="flask-outline" size={13} color={Colors.warning} />
                          <Text style={styles.demoNoticeText}>{DEMO_CODE_NOTICE}</Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    // Issuing failed at reserve time: be honest, point at the
                    // retry on the stay details screen. Never show a stale code.
                    <View style={styles.codeStrip} testID="door-code-missing">
                      <Ionicons name="keypad-outline" size={18} color={Colors.textMid} />
                      <View style={styles.codeTextCol}>
                        <Text style={styles.codeLabel}>DOOR CODE</Text>
                        <Text style={styles.codeHint}>
                          {CODE_UNAVAILABLE_NOTICE} Open the stay to try again.
                        </Text>
                      </View>
                    </View>
                  ))}

                {/* Price row */}
                <View style={styles.priceRow}>
                  <Text style={styles.price}>
                    ${item.totalPrice}
                    <Text style={styles.priceCurrency}> AUD</Text>
                  </Text>
                  <Text style={styles.perNight}>
                    {isPast || status.key === 'cancelled' ? '' : 'Pay at the property'}
                    {listing && !isPast && status.key !== 'cancelled' ? ' · ' : ''}
                    {listing ? `$${listing.pricePerNight}/night` : ''}
                  </Text>
                </View>

                {/* Action footer */}
                <View style={styles.actionRow}>
                  {listing && (
                    <Pressable
                      style={({ pressed }) => [
                        styles.actionPrimary,
                        isCurrent && styles.actionPrimaryCurrent,
                        pressed && styles.actionPressed,
                      ]}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        openDirections(listing);
                      }}
                    >
                      <Text
                        style={[
                          styles.actionPrimaryText,
                          isCurrent && styles.actionPrimaryTextCurrent,
                        ]}
                      >
                        Get directions
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={({ pressed }) => [
                      styles.actionSecondary,
                      pressed && styles.actionPressed,
                    ]}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      router.push(`/confirmation/${item.id}`);
                    }}
                  >
                    <Text style={styles.actionSecondaryText}>Stay details</Text>
                  </Pressable>
                </View>
              </View>
            </Pressable>
          );
        }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        SectionSeparatorComponent={() => <View style={styles.sectionSeparator} />}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  list: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },

  screenTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },

  // Sections
  sectionTitle: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },
  sectionSeparator: {
    height: Spacing.sm,
  },

  // Card
  card: {
    backgroundColor: Colors.bgElevated,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardCurrent: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.accent,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  heroImage: {
    width: '100%',
    height: 140,
  },
  cardBody: {
    padding: Spacing.md,
    gap: Spacing.md,
  },

  // Header
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  nameRow: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  listingName: {
    color: Colors.textHi,
    fontSize: FontSize.lg,
    fontWeight: '700',
  },
  listingType: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: Spacing.xxs,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.pill,
  },
  statusText: {
    fontSize: FontSize.caption,
    fontWeight: '700',
  },
  statusDetail: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
    marginTop: -Spacing.sm,
  },

  // Door code
  codeStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  codeStripActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  codeTextCol: {
    flex: 1,
  },
  codeLabel: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    fontWeight: '700',
    letterSpacing: 1,
  },
  codeHint: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
  codeValue: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    letterSpacing: 4,
  },
  codeValueActive: {
    color: Colors.accent,
  },
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.warning,
    backgroundColor: Colors.warningBg,
  },
  demoNoticeText: {
    color: Colors.warning,
    fontSize: FontSize.caption,
    fontWeight: '600',
    flexShrink: 1,
  },

  // Dates
  datesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgElevatedHi,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  dateBlock: {
    alignItems: 'flex-start',
  },
  dateBlockEnd: {
    alignItems: 'flex-end',
  },
  dateLabel: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: Spacing.xs,
  },
  dateDay: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    lineHeight: 28,
  },
  dateMonth: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    marginTop: Spacing.xxs,
  },
  datesConnector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
  },
  connectorLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  nightsChip: {
    backgroundColor: Colors.accentMuted,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: BorderRadius.pill,
  },
  nightsLabel: {
    color: Colors.accent,
    fontSize: FontSize.caption,
    fontWeight: '700',
  },

  // Price
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  price: {
    color: Colors.accent,
    fontSize: FontSize.lg,
    fontWeight: '700',
  },
  priceCurrency: {
    color: Colors.textLo,
    fontSize: FontSize.label,
    fontWeight: '400',
  },
  perNight: {
    color: Colors.textMid,
    fontSize: FontSize.label,
  },

  // Actions
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.md,
  },
  actionPrimary: {
    flex: 1,
    backgroundColor: Colors.bgElevatedHi,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
  },
  actionPrimaryCurrent: {
    backgroundColor: Colors.accent,
  },
  actionPrimaryText: {
    color: Colors.textHi,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  actionPrimaryTextCurrent: {
    color: Colors.onAccent,
  },
  actionSecondary: {
    flex: 1,
    backgroundColor: Colors.bgElevatedHi,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
  },
  actionSecondaryText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  actionPressed: {
    opacity: 0.7,
  },

  // Separators
  separator: {
    height: Spacing.md,
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    marginBottom: Spacing.sm,
  },
  emptyText: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  emptyCta: {
    backgroundColor: Colors.accent,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm + Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  emptyCtaPressed: {
    opacity: 0.8,
  },
  emptyCtaText: {
    color: Colors.onAccent,
    fontSize: FontSize.body,
    fontWeight: '700',
  },
});
