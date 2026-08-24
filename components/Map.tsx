import { useEffect } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { Colors, FontSize, Spacing, ThemeName } from '@/constants/theme';
import { Listing } from '@/types';

interface MapProps {
  listings: (Listing & { pinLabel?: string })[];
  onMarkerPress: (listing: Listing) => void;
  theme: ThemeName;
  userLocation?: { latitude: number; longitude: number } | null;
  initialCenter?: [number, number];
  initialZoom?: number;
  onReady?: () => void;
  focus?: { latitude: number; longitude: number; nonce: number } | null;
}

// Native fallback — Leaflet is web-only.
// For native, swap this with react-native-maps.
export default function Map({ listings, onMarkerPress, onReady }: MapProps) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        Map view is available on web.{'\n'}
        For native, integrate react-native-maps.
      </Text>
      {listings.filter((l) => l.available).map((listing) => (
        <Text
          key={listing.id}
          style={styles.listingLink}
          onPress={() => onMarkerPress(listing)}
        >
          📍 {listing.name} — ${listing.pricePerNight}/night
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    justifyContent: 'center',
  },
  text: {
    color: Colors.textSecondary,
    fontSize: FontSize.md,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  listingLink: {
    color: Colors.accent,
    fontSize: FontSize.md,
    paddingVertical: Spacing.sm,
    textAlign: 'center',
  },
});
