import { useState, useMemo, useCallback } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Map from '@/components/Map';
import ListingPreviewSheet from '@/components/ListingPreviewSheet';
import { useStore } from '@/store';
import { Listing } from '@/types';
import { Colors, FontSize, Spacing, BorderRadius, Shadows } from '@/constants/theme';

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function ExploreScreen() {
  const router = useRouter();
  const listings = useStore((s) => s.listings);
  const userLocation = useStore((s) => s.userLocation);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [focus, setFocus] = useState<{ latitude: number; longitude: number; nonce: number } | null>(null);
  const onMapReady = useCallback(() => setMapReady(true), []);

  const availableListings = useMemo(() => listings.filter((l) => l.available), [listings]);

  // Simple client-side filter over the catalogue — no search backend.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    return availableListings
      .filter((l) => l.name.toLowerCase().includes(q) || l.address.toLowerCase().includes(q))
      .filter((l) => (seen.has(l.propertyId) ? false : (seen.add(l.propertyId), true)))
      .slice(0, 5);
  }, [availableListings, query]);

  const pickMatch = (listing: Listing) => {
    setQuery('');
    setFocus({ latitude: listing.latitude, longitude: listing.longitude, nonce: Date.now() });
    setSelectedListing(listing);
  };

  const getDistance = useCallback(
    (listing: Listing) => {
      if (!userLocation) return undefined;
      return distanceKm(userLocation.latitude, userLocation.longitude, listing.latitude, listing.longitude);
    },
    [userLocation]
  );

  return (
    <View style={styles.container}>
      <Map
        listings={availableListings}
        onMarkerPress={(listing) => setSelectedListing(listing)}
        onReady={onMapReady}
        focus={focus}
      />

      {/* Loading state while tiles come in */}
      {!mapReady && (
        <View style={styles.loading} pointerEvents="none" testID="map-loading">
          <ActivityIndicator size="large" color={Colors.accent} />
          <Text style={styles.loadingText}>Loading map…</Text>
        </View>
      )}

      {/* Entry point: title, search, browse, and a hint about the pins */}
      <View style={styles.header} pointerEvents="box-none">
        <View style={styles.headerCard}>
          <Text style={styles.title}>Find a room for tonight</Text>
          <View style={[styles.searchRow, searchFocused && styles.searchRowFocused]}>
            <Ionicons name="search" size={18} color={Colors.textLo} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, town or highway"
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
          {query.trim().length > 0 && (
            <View style={styles.results}>
              {matches.length === 0 ? (
                <Text style={styles.noResults}>No rooms match “{query.trim()}”. Try a town or highway name.</Text>
              ) : (
                matches.map((l) => (
                  <Pressable
                    key={l.id}
                    style={({ pressed }) => [styles.resultRow, pressed && styles.resultRowPressed]}
                    onPress={() => pickMatch(l)}
                  >
                    <Ionicons name="location-outline" size={16} color={Colors.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName} numberOfLines={1}>{l.name}</Text>
                      <Text style={styles.resultAddress} numberOfLines={1}>{l.address}</Text>
                    </View>
                    <Text style={styles.resultPrice}>from ${l.pricePerNight}</Text>
                  </Pressable>
                ))
              )}
            </View>
          )}
          <View style={styles.headerFooter}>
            <Text style={styles.hint}>Tap a price pin to preview a room</Text>
            <Pressable
              style={({ pressed }) => [styles.browseButton, pressed && styles.browseButtonPressed]}
              onPress={() => router.push('/(tabs)/listings')}
            >
              <Text style={styles.browseText}>Browse all stays</Text>
              <Ionicons name="arrow-forward" size={14} color={Colors.bg} />
            </Pressable>
          </View>
        </View>
      </View>

      {selectedListing && (
        <View style={styles.sheetOverlay}>
          <ListingPreviewSheet
            listing={selectedListing}
            distanceKm={getDistance(selectedListing)}
            onViewDetails={() => {
              setSelectedListing(null);
              router.push(`/listing/${selectedListing.id}`);
            }}
            onBookNow={() => {
              setSelectedListing(null);
              router.push(`/booking/${selectedListing.id}`);
            }}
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
    backgroundColor: Colors.background,
  },
  sheetOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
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
    padding: Spacing.md,
    gap: Spacing.sm,
    ...Shadows.lg,
  },
  title: {
    color: Colors.textHi,
    fontSize: FontSize.h2,
    fontWeight: '700',
  },
  searchRow: {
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
    boxShadow: '0 0 0 3px rgba(232, 165, 48, 0.28)',
  },
  results: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.xs,
  },
  noResults: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    paddingVertical: Spacing.sm,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  resultRowPressed: {
    opacity: 0.7,
  },
  resultName: {
    color: Colors.textHi,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  resultAddress: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
  },
  resultPrice: {
    color: Colors.accent,
    fontSize: FontSize.caption,
    fontWeight: '700',
  },
  headerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  hint: {
    color: Colors.textMid,
    fontSize: FontSize.caption,
    flexShrink: 1,
  },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.accent,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.pill,
  },
  browseButtonPressed: {
    opacity: 0.85,
  },
  browseText: {
    color: Colors.bg,
    fontSize: FontSize.label,
    fontWeight: '700',
  },
});
