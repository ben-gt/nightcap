import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Map from '@/components/Map';
import ListingImage from '@/components/ListingImage';
import QuickBookSheet from '@/components/QuickBookSheet';
import ThemeToggle from '@/components/ThemeToggle';
import { useStore } from '@/store';
import { useTheme } from '@/contexts/theme';
import { useGeolocation } from '@/lib/useGeolocation';
import { distanceKm, formatDistance } from '@/lib/geo';
import { listingAvailability, tonightRange } from '@/lib/availability';
import { Listing } from '@/types';
import { Colors, FontSize, Spacing, BorderRadius, Shadows } from '@/constants/theme';

// Last-used view survives reloads — hand-rolled localStorage, same pattern
// and reasoning as the booking store (zustand persist is off-limits).
const VIEW_MODE_KEY = 'nightcap.viewMode.v1';
type ViewMode = 'map' | 'list';

function loadViewMode(): ViewMode {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VIEW_MODE_KEY) : null;
    return raw === 'list' ? 'list' : 'map';
  } catch {
    return 'map';
  }
}

function saveViewMode(mode: ViewMode) {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Storage unavailable: the choice still applies for this session.
  }
}

/**
 * The first screen, built for "I need a bed tonight, one-handed, at the
 * roadside": one search field, one Map|List switch, one Near-me button, and
 * rooms that open straight into a pre-filled booking sheet. Both views draw
 * from the same filtered set, so they can never disagree.
 */
export default function ExploreScreen() {
  const listings = useStore((s) => s.listings);
  const properties = useStore((s) => s.properties);
  const bookings = useStore((s) => s.bookings);
  const { theme } = useTheme();
  const { location, status: geoStatus, error: geoError, locate } = useGeolocation();

  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [focus, setFocus] = useState<{ latitude: number; longitude: number; nonce: number } | null>(null);
  const onMapReady = useCallback(() => setMapReady(true), []);

  const switchView = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  // A fresh fix recentres the map on the real position (never on a guess).
  const lastFixRef = useRef(location);
  useEffect(() => {
    if (location && location !== lastFixRef.current) {
      setFocus({ latitude: location.latitude, longitude: location.longitude, nonce: Date.now() });
    }
    lastFixRef.current = location;
  }, [location]);

  // ONE result set for both views: rooms genuinely bookable TONIGHT —
  // on sale, not closed by the host for tonight, and not booked out —
  // filtered by the search text. The map shows exactly these pins; the list
  // shows exactly these rows. "Rooms tonight" is a promise, so the filter
  // uses the same availability rule the reserve flow enforces.
  const visibleListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const { checkIn, checkOut } = tonightRange();
    let result = listings.filter(
      (l) =>
        listingAvailability(properties, l.propertyId, l.roomTypeId, checkIn, checkOut, bookings)
          .available
    );
    if (q) {
      result = result.filter(
        (l) => l.name.toLowerCase().includes(q) || l.address.toLowerCase().includes(q)
      );
    }
    return result;
  }, [listings, properties, bookings, query]);

  // One entry per PROPERTY — its cheapest bookable room tonight. Room types
  // share the property's coordinates, so per-room pins stack unusably; the
  // pin/row price is the real cheapest room and opens that exact room
  // ("+" marks properties with dearer rooms, reachable via Details/Browse).
  const visibleProperties = useMemo(() => {
    // Plain records ("Map" is the map component in this file).
    const cheapest: Record<string, Listing> = {};
    const roomCounts: Record<string, number> = {};
    for (const l of visibleListings) {
      roomCounts[l.propertyId] = (roomCounts[l.propertyId] ?? 0) + 1;
      const cur = cheapest[l.propertyId];
      if (!cur || l.pricePerNight < cur.pricePerNight) cheapest[l.propertyId] = l;
    }
    return Object.values(cheapest).map((l) => ({
      ...l,
      morePrices: (roomCounts[l.propertyId] ?? 1) > 1,
      pinLabel: `$${l.pricePerNight}${(roomCounts[l.propertyId] ?? 1) > 1 ? '+' : ''}`,
    }));
  }, [visibleListings]);

  // List order: nearest first once we truly know where the user is,
  // otherwise cheapest first. Distances only exist with a real fix.
  const sortedListings = useMemo(() => {
    const sorted = [...visibleProperties];
    if (location) {
      sorted.sort(
        (a, b) =>
          distanceKm(location.latitude, location.longitude, a.latitude, a.longitude) -
          distanceKm(location.latitude, location.longitude, b.latitude, b.longitude)
      );
    } else {
      sorted.sort((a, b) => a.pricePerNight - b.pricePerNight);
    }
    return sorted;
  }, [visibleProperties, location]);

  const getDistance = useCallback(
    (listing: Listing) =>
      location
        ? distanceKm(location.latitude, location.longitude, listing.latitude, listing.longitude)
        : undefined,
    [location]
  );

  const renderRow = useCallback(
    ({ item }: { item: Listing }) => {
      const d = getDistance(item);
      return (
        <Pressable
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          onPress={() => setSelectedListing(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, $${item.pricePerNight} a night${d != null ? `, ${formatDistance(d)} away` : ''}. Opens the booking sheet.`}
          testID={`home-listing-${item.id}`}
        >
          <ListingImage uri={item.images[0]} style={styles.rowImage} />
          <View style={styles.rowInfo}>
            <Text style={styles.rowName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.rowAddress} numberOfLines={1}>{item.address}</Text>
            <View style={styles.rowMeta}>
              <Text style={styles.rowPrice}>{(item as any).morePrices ? 'from ' : ''}${item.pricePerNight}</Text>
              <Text style={styles.rowPerNight}>/night</Text>
              {item.rating != null && (item.reviewCount ?? 0) > 0 && (
                <Text style={styles.rowRating}>★ {item.rating}</Text>
              )}
              {d != null && <Text style={styles.rowDistance}>{formatDistance(d)}</Text>}
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textLo} />
        </Pressable>
      );
    },
    [getDistance]
  );

  const countLine =
    query.trim().length > 0
      ? `${visibleProperties.length} ${visibleProperties.length === 1 ? 'place matches' : 'places match'} “${query.trim()}”`
      : `${visibleProperties.length} places with rooms tonight`;

  return (
    <View style={styles.container}>
      {/* The map stays mounted across view switches so toggling back is
          instant and keeps its position; the list simply covers it. */}
      <View style={styles.content}>
        <Map
          listings={visibleProperties}
          onMarkerPress={(listing) => setSelectedListing(listing)}
          onReady={onMapReady}
          focus={focus}
          theme={theme}
          userLocation={location}
        />
        {viewMode === 'map' && !mapReady && (
          <View style={styles.loading} pointerEvents="none" testID="map-loading">
            <ActivityIndicator size="large" color={Colors.accent} />
            <Text style={styles.loadingText}>Loading map…</Text>
          </View>
        )}
        {viewMode === 'list' && (
          <View style={styles.listOverlay} testID="home-list">
            <FlatList
              data={sortedListings}
              keyExtractor={(item) => item.id}
              renderItem={renderRow}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {query.trim()
                    ? `No rooms match “${query.trim()}”. Try a town or highway name.`
                    : 'No rooms are available tonight — check back soon.'}
                </Text>
              }
            />
          </View>
        )}
      </View>

      {/* Control bar: search / theme, view switch / near-me, status */}
      <View style={styles.header}>
        <View style={styles.headerCard}>
          <View style={styles.controlRow}>
            <View style={[styles.searchRow, searchFocused && styles.searchRowFocused]}>
              <Ionicons name="search" size={18} color={Colors.textLo} />
              <TextInput
                style={styles.searchInput}
                placeholder="Town, highway or motel name"
                placeholderTextColor={Colors.textLo}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                returnKeyType="search"
                testID="explore-search"
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
              />
              {query.length > 0 && (
                <Pressable onPress={() => setQuery('')} hitSlop={13} accessibilityLabel="Clear search" accessibilityRole="button">
                  <Ionicons name="close-circle" size={18} color={Colors.textLo} />
                </Pressable>
              )}
            </View>
            <ThemeToggle />
          </View>

          <View style={styles.controlRow}>
            <View style={styles.segmented} accessibilityRole="tablist">
              {(['map', 'list'] as ViewMode[]).map((mode) => {
                const active = viewMode === mode;
                return (
                  <Pressable
                    key={mode}
                    style={[styles.segment, active && styles.segmentActive]}
                    onPress={() => switchView(mode)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={mode === 'map' ? 'Map view' : 'List view'}
                    testID={`view-${mode}${active ? '-active' : ''}`}
                  >
                    <Ionicons
                      name={mode === 'map' ? 'map-outline' : 'list-outline'}
                      size={16}
                      color={active ? Colors.onAccent : Colors.textMid}
                    />
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {mode === 'map' ? 'Map' : 'List'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={({ pressed }) => [styles.nearMe, pressed && styles.nearMePressed]}
              onPress={locate}
              disabled={geoStatus === 'locating'}
              accessibilityRole="button"
              accessibilityLabel="Show stays near my location"
              testID="near-me"
            >
              {geoStatus === 'locating' ? (
                <ActivityIndicator size="small" color={Colors.accent} />
              ) : (
                <Ionicons
                  name={location ? 'locate' : 'locate-outline'}
                  size={18}
                  color={Colors.accent}
                />
              )}
              <Text style={styles.nearMeText}>Near me</Text>
            </Pressable>
          </View>

          <Text style={styles.countLine} testID="home-count">
            {countLine}
            {location ? ' · nearest first' : ''}
          </Text>
          {geoError && (
            <Text style={styles.geoError} testID="geo-error">
              {geoError}
            </Text>
          )}
        </View>
      </View>

      {/* Booking sheet: opens pre-filled for tonight; Reserve then Confirm. */}
      {selectedListing && (
        <View style={styles.sheetLayer}>
          <Pressable
            style={styles.sheetBackdrop}
            onPress={() => setSelectedListing(null)}
            accessibilityLabel="Close booking sheet"
          />
          <QuickBookSheet
            listing={selectedListing}
            distanceKm={getDistance(selectedListing)}
            onClose={() => setSelectedListing(null)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    flex: 1,
    position: 'relative',
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    zIndex: 5,
  },
  loadingText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
  },
  listOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bg,
    zIndex: 6,
  },
  listContent: {
    // Clear the floating control card, then normal padding.
    paddingTop: 172,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    minHeight: 72,
  },
  rowPressed: {
    opacity: 0.8,
  },
  rowImage: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.md,
  },
  rowInfo: {
    flex: 1,
  },
  rowName: {
    color: Colors.textHi,
    fontSize: FontSize.body,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  rowAddress: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    marginTop: 1,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  rowPrice: {
    color: Colors.accent,
    fontSize: FontSize.body,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  rowPerNight: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
  },
  rowRating: {
    color: Colors.warning,
    fontSize: FontSize.caption,
    fontWeight: '600',
    marginLeft: Spacing.xs,
  },
  rowDistance: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    fontWeight: '600',
    marginLeft: 'auto',
  },
  empty: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  header: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    zIndex: 10,
    alignItems: 'center',
  },
  headerCard: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.lg,
    padding: Spacing.sm,
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  searchRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    color: Colors.textHi,
    fontSize: FontSize.body,
    paddingVertical: Spacing.sm,
    // Suppress the browser's own focus outline: the field carries one accent ring instead.
    outlineWidth: 0,
  },
  searchRowFocused: {
    borderColor: Colors.accent,
    boxShadow: `0 0 0 3px ${Colors.focusRing}`,
  },
  segmented: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    padding: 3,
    gap: 3,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    minHeight: 38,
    borderRadius: BorderRadius.sm + 2,
  },
  segmentActive: {
    backgroundColor: Colors.accent,
  },
  segmentText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  segmentTextActive: {
    color: Colors.onAccent,
  },
  nearMe: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    borderColor: Colors.accent,
  },
  nearMePressed: {
    backgroundColor: Colors.accentMuted,
  },
  nearMeText: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '700',
    fontFamily: 'Inter-Bold',
  },
  countLine: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    paddingHorizontal: Spacing.xs,
  },
  geoError: {
    color: Colors.danger,
    fontSize: FontSize.small,
    lineHeight: 18,
    paddingHorizontal: Spacing.xs,
  },
  sheetLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.overlay,
  },
});
