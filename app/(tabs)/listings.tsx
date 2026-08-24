import { useEffect, useMemo, useState, useCallback } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import {
  Platform,
  StyleSheet,
  View,
  FlatList,
  Text,
  TextInput,
  Pressable,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import ListingCard from '@/components/ListingCard';
import { useStore } from '@/store';
import { listingAvailability, tonightRange } from '@/lib/availability';
import { Colors, FontSize, Spacing, BorderRadius } from '@/constants/theme';
import { Listing, PropertyType } from '@/types';

/** Haversine distance in km between two lat/lng points. */
function distanceKm(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

type SortOption = 'distance' | 'price-asc' | 'price-desc';

const sortLabels: Record<SortOption, string> = {
  distance: 'Nearest first',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
};

const typeLabels: Record<PropertyType, string> = {
  cabin: 'Cabin',
  motel: 'Motel',
  pod: 'Sleep Pod',
  'rv-park': 'RV Park',
  lodge: 'Lodge',
  campground: 'Campground',
};

const ALL_TYPES = Object.keys(typeLabels) as PropertyType[];

export default function ListingsScreen() {
  const router = useRouter();
  const listings = useStore((s) => s.listings);
  const properties = useStore((s) => s.properties);
  const bookings = useStore((s) => s.bookings);
  const userLocation = useStore((s) => s.userLocation);
  const setUserLocation = useStore((s) => s.setUserLocation);

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOption>('distance');
  const [selectedTypes, setSelectedTypes] = useState<Set<PropertyType>>(new Set());
  const [availableOnly, setAvailableOnly] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  // Right-edge fade + chevron until the chip row is scrolled to its end.
  const [chipsAtEnd, setChipsAtEnd] = useState(false);
  const onChipScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    setChipsAtEnd(contentOffset.x + layoutMeasurement.width >= contentSize.width - 4);
  }, []);

  useEffect(() => {
    if (userLocation) return;
    if (Platform.OS === 'web' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    }
  }, []);

  const toggleType = useCallback((type: PropertyType) => {
    setSelectedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }, []);

  const getDist = useCallback(
    (listing: Listing): number | undefined => {
      if (!userLocation) return undefined;
      return distanceKm(userLocation.latitude, userLocation.longitude, listing.latitude, listing.longitude);
    },
    [userLocation],
  );

  // "Nearest first" needs a location; until we have one the effective sort
  // falls back to price so a chip is always visibly selected.
  const effectiveSort: SortOption = sort === 'distance' && !userLocation ? 'price-asc' : sort;

  const results = useMemo(() => {
    let filtered = listings;

    // Text search
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(
        (l) => l.name.toLowerCase().includes(q) || l.address.toLowerCase().includes(q),
      );
    }

    // Type filter
    if (selectedTypes.size > 0) {
      filtered = filtered.filter((l) => selectedTypes.has(l.type));
    }

    // Availability filter — "available tonight" for real: on sale, not
    // closed by the host tonight, and not booked out (same rule as reserve).
    if (availableOnly) {
      const { checkIn, checkOut } = tonightRange();
      filtered = filtered.filter(
        (l) =>
          listingAvailability(properties, l.propertyId, l.roomTypeId, checkIn, checkOut, bookings)
            .available
      );
    }

    // Sort
    const sorted = [...filtered];
    switch (effectiveSort) {
      case 'distance':
        if (userLocation) {
          sorted.sort(
            (a, b) =>
              distanceKm(userLocation.latitude, userLocation.longitude, a.latitude, a.longitude) -
              distanceKm(userLocation.latitude, userLocation.longitude, b.latitude, b.longitude),
          );
        }
        break;
      case 'price-asc':
        sorted.sort((a, b) => a.pricePerNight - b.pricePerNight);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.pricePerNight - a.pricePerNight);
        break;
    }

    return sorted;
  }, [listings, properties, bookings, search, selectedTypes, availableOnly, effectiveSort, userLocation]);

  const hasActiveFilters = search.trim() || selectedTypes.size > 0 || availableOnly;

  return (
    <View style={styles.container}>
      {/* Sticky search bar */}
      <View style={styles.searchContainer}>
        <TextInput
          style={[styles.searchInput, searchFocused && styles.searchInputFocused]}
          placeholder="Search by name, town or highway"
          placeholderTextColor={Colors.textLo}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
        />
        {search.length > 0 && (
          <Pressable
            style={styles.clearButton}
            onPress={() => setSearch('')}
            accessibilityLabel="Clear search"
            accessibilityRole="button"
          >
            <Ionicons name="close-circle" size={20} color={Colors.textLo} />
          </Pressable>
        )}
      </View>

      {/* Filter chips row - separate background, own z-index */}
      <View style={styles.filterContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          onScroll={onChipScroll}
          scrollEventThrottle={32}
          testID="chip-row"
        >
          {(Object.keys(sortLabels) as SortOption[]).map((key) => {
            if (key === 'distance' && !userLocation) return null;
            const active = effectiveSort === key;
            return (
              <Pressable
                key={key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSort(key)}
                accessibilityState={{ selected: active }}
                testID={`sort-${key}${active ? '-active' : ''}`}
              >
                {active && (
                  <Ionicons name="checkmark" size={14} color={Colors.accent} style={styles.chipCheck} />
                )}
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {sortLabels[key]}
                </Text>
              </Pressable>
            );
          })}

          <View style={styles.chipDivider} />

          {/* Type filters */}
          {ALL_TYPES.map((type) => {
            const active = selectedTypes.has(type);
            return (
              <Pressable
                key={type}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => toggleType(type)}
                accessibilityState={{ selected: active }}
              >
                {active && (
                  <Ionicons name="checkmark" size={14} color={Colors.accent} style={styles.chipCheck} />
                )}
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {typeLabels[type]}
                </Text>
              </Pressable>
            );
          })}

          <View style={styles.chipDivider} />

          {/* Available only */}
          <Pressable
            style={[styles.chip, availableOnly && styles.chipActive]}
            onPress={() => setAvailableOnly((v) => !v)}
            accessibilityState={{ selected: availableOnly }}
          >
            {availableOnly && (
              <Ionicons name="checkmark" size={14} color={Colors.accent} style={styles.chipCheck} />
            )}
            <Text style={[styles.chipText, availableOnly && styles.chipTextActive]}>
              Available only
            </Text>
          </Pressable>
        </ScrollView>
        {!chipsAtEnd && (
          <View style={styles.chipFade} pointerEvents="none" testID="chip-fade">
            {/* Transparent → solid so the half-visible chip reads as "more to the right". */}
            {Platform.OS === 'web' && (
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: 0,
                  right: 0,
                  background: `linear-gradient(to right, ${Colors.bgElevatedFade}, ${Colors.bgElevated} 55%)`,
                }}
              />
            )}
            <Ionicons name="chevron-forward" size={16} color={Colors.textMid} />
          </View>
        )}
      </View>

      {/* Results count */}
      {hasActiveFilters && (
        <Text style={styles.resultCount}>
          {results.length} {results.length === 1 ? 'result' : 'results'}
        </Text>
      )}

      {/* Listing cards */}
      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <ListingCard
            listing={item}
            distanceKm={getDist(item)}
            onPress={() => router.push(`/listing/${item.id}`)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {hasActiveFilters ? 'Nothing matches those filters. Try clearing one.' : 'No stays listed yet — check back soon.'}
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  searchContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.bg,
    zIndex: 2,
    position: 'relative',
  },
  searchInput: {
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    color: Colors.textHi,
    fontSize: FontSize.md,
    minHeight: 48,
    // Suppress the browser's own focus outline: the field carries one accent ring instead.
    outlineWidth: 0,
  },
  searchInputFocused: {
    borderColor: Colors.accent,
    boxShadow: `0 0 0 3px ${Colors.focusRing}`,
  },
  clearButton: {
    position: 'absolute',
    right: Spacing.md,
    top: Spacing.md,
    height: 48,
    width: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterContainer: {
    backgroundColor: Colors.bgElevated,
    zIndex: 1,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    position: 'relative',
  },
  chipRow: {
    paddingLeft: Spacing.md,
    // Room for the last chip to clear the fade when scrolled fully.
    paddingRight: Spacing.xl + Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
    alignItems: 'center',
  },
  chipFade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 56,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgElevatedHi,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 36,
  },
  chipActive: {
    backgroundColor: Colors.accentMuted,
    borderColor: Colors.accent,
  },
  chipCheck: {
    marginRight: 4,
  },
  chipText: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    fontWeight: '600',
  },
  chipTextActive: {
    color: Colors.accent,
  },
  chipDivider: {
    width: 1,
    height: 20,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.xs,
  },
  resultCount: {
    color: Colors.textMid,
    fontSize: FontSize.small,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  list: {
    padding: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.md,
  },
  separator: {
    height: 0,
  },
  empty: {
    color: Colors.textMid,
    fontSize: FontSize.md,
    textAlign: 'center',
    marginTop: Spacing.xxl,
  },
});
