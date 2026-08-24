import { useEffect, useRef, useState, useCallback } from 'react';
import { StyleSheet, View, Pressable, Text } from 'react-native';
import { Colors, Spacing, BorderRadius } from '@/constants/theme';
import { Listing } from '@/types';
import { useStore } from '@/store';

// Dark tile layer — matches the app's dark theme
const TILE_URL = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

/** CSS overrides for Leaflet controls to match dark theme */
const DARK_THEME_CSS = `
  .leaflet-control-zoom a,
  .leaflet-touch .leaflet-control-zoom a {
    background-color: ${Colors.bgElevated} !important;
    color: ${Colors.textHi} !important;
    border-color: ${Colors.border} !important;
    /* 44x44 minimum touch target (Leaflet's default is 30x30) */
    width: 44px !important;
    height: 44px !important;
    line-height: 44px !important;
    font-size: 22px !important;
  }
  .leaflet-control-zoom a:hover {
    background-color: ${Colors.bgElevatedHi} !important;
  }
  .leaflet-control-zoom {
    border: 1px solid ${Colors.border} !important;
    border-radius: 8px !important;
    overflow: hidden;
  }
  .rr-marker {
    background: transparent !important;
    border: none !important;
  }
`;

interface MapProps {
  listings: Listing[];
  onMarkerPress: (listing: Listing) => void;
  initialCenter?: [number, number];
  initialZoom?: number;
  /** Fired once the first map tiles have rendered (or after a fallback timeout). */
  onReady?: () => void;
  /** Fly to a listing; `nonce` lets the same listing be re-focused. */
  focus?: { latitude: number; longitude: number; nonce: number } | null;
}

const GEOLOCATION_ZOOM = 9;
const READY_FALLBACK_MS = 6000;

function createPriceIcon(L: any, price: number, available: boolean) {
  const bg = available ? Colors.bgElevated : Colors.bgElevated;
  const textColor = available ? Colors.accent : Colors.textLo;
  const borderColor = available
    ? 'rgba(245,238,220,0.6)'
    : 'rgba(245,238,220,0.25)';
  const opacity = available ? '1' : '0.7';

  return L.divIcon({
    className: 'rr-marker',
    html: `<div style="
      background: ${bg};
      color: ${textColor};
      padding: 3px 8px;
      border-radius: 12px;
      font-weight: 700;
      font-size: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
      white-space: nowrap;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
      border: 1.5px solid ${borderColor};
      cursor: pointer;
      opacity: ${opacity};
      transition: transform 0.15s;
    ">$${price}</div>`,
    iconSize: [52, 24],
    iconAnchor: [26, 12],
  });
}

function createYouAreHereIcon(L: any) {
  return L.divIcon({
    className: 'rr-marker rr-you',
    html: `<div style="
      width: 16px; height: 16px;
      background: #3b82f6;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 0 0 6px rgba(59,130,246,0.25), 0 2px 8px rgba(0,0,0,0.4);
    "></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function injectDarkThemeCSS() {
  if (document.getElementById('rr-leaflet-dark-css')) return;
  const style = document.createElement('style');
  style.id = 'rr-leaflet-dark-css';
  style.textContent = DARK_THEME_CSS;
  document.head.appendChild(style);
}

export default function Map({
  listings,
  onMarkerPress,
  initialCenter = [-30.0, 135.0],
  initialZoom = 5,
  onReady,
  focus,
}: MapProps) {
  const mapRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const userMarkerRef = useRef<any>(null);
  const userLocationRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const [leaflet, setLeaflet] = useState<any>(null);
  const setUserLocation = useStore((s) => s.setUserLocation);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const recenter = useCallback(() => {
    if (!mapRef.current || !userLocationRef.current) return;
    const { latitude, longitude } = userLocationRef.current;
    mapRef.current.setView([latitude, longitude], GEOLOCATION_ZOOM, { animate: true });
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      const L = await import('leaflet');

      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css';
        document.head.appendChild(link);
      }

      // Inject dark theme overrides for Leaflet controls
      injectDarkThemeCSS();

      if (!mounted || !mapContainerRef.current) return;
      if (mapRef.current) return;

      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
        iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
      });

      const map = L.map(mapContainerRef.current, {
        zoomControl: false,
      }).setView(initialCenter, initialZoom);

      // Dark tiles. The screen shows a loading state until they have drawn
      // (or until the fallback fires, so a slow tile CDN can't hide the map).
      const tiles = L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
      let readyFired = false;
      const fireReady = () => {
        if (readyFired || !mounted) return;
        readyFired = true;
        onReadyRef.current?.();
      };
      tiles.once('load', fireReady);
      setTimeout(fireReady, READY_FALLBACK_MS);

      // Open showing every pin rather than a fixed country-level view.
      if (listings.length > 1) {
        map.fitBounds(
          listings.map((l) => [l.latitude, l.longitude] as [number, number]),
          { padding: [48, 48], maxZoom: 9 }
        );
      } else if (listings.length === 1) {
        map.setView([listings[0].latitude, listings[0].longitude], 9);
      }

      // Zoom control — bottom left (the top edge holds the search header)
      L.control.zoom({ position: 'bottomleft' }).addTo(map);

      // Geolocate
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!mounted) return;
            const { latitude, longitude } = pos.coords;
            setUserLocation({ latitude, longitude });
            userLocationRef.current = { latitude, longitude };
            // Keep every pin in view alongside the user rather than zooming
            // to a spot that may have no rooms nearby.
            if (listings.length > 0) {
              map.fitBounds(
                [...listings.map((l) => [l.latitude, l.longitude] as [number, number]), [latitude, longitude]],
                { padding: [48, 48], maxZoom: GEOLOCATION_ZOOM }
              );
            } else {
              map.setView([latitude, longitude], GEOLOCATION_ZOOM);
            }

            userMarkerRef.current = L.marker([latitude, longitude], {
              icon: createYouAreHereIcon(L),
              interactive: false,
              zIndexOffset: 1000,
            }).addTo(map);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
        );
      }

      // Add listing markers
      listings.forEach((listing) => {
        const marker = L.marker([listing.latitude, listing.longitude], {
          icon: createPriceIcon(L, listing.pricePerNight, listing.available),
        }).addTo(map);
        if (listing.available) {
          marker.on('click', () => onMarkerPress(listing));
        }
        marker.bindTooltip(listing.name, { direction: 'top', offset: [0, -14] });
      });

      mapRef.current = map;
      setLeaflet(L);
    }

    init();

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Fly to a listing chosen from the search box
  useEffect(() => {
    if (!mapRef.current || !focus) return;
    mapRef.current.setView([focus.latitude, focus.longitude], 12, { animate: true });
  }, [focus]);

  // Update listing markers without removing user location dot
  useEffect(() => {
    if (!mapRef.current || !leaflet) return;

    const map = mapRef.current;

    // Only remove listing markers (not the user location marker)
    map.eachLayer((layer: any) => {
      if (layer instanceof leaflet.Marker && layer !== userMarkerRef.current) {
        map.removeLayer(layer);
      }
    });

    listings.forEach((listing) => {
      const marker = leaflet
        .marker([listing.latitude, listing.longitude], {
          icon: createPriceIcon(leaflet, listing.pricePerNight, listing.available),
        })
        .addTo(map);
      if (listing.available) {
        marker.on('click', () => onMarkerPress(listing));
      }
      marker.bindTooltip(listing.name, { direction: 'top', offset: [0, -14] });
    });
  }, [listings, leaflet]);

  return (
    <View style={styles.container}>
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%' }} />
      <Pressable
        style={({ pressed }) => [styles.recenterButton, pressed && styles.recenterPressed]}
        onPress={recenter}
        accessibilityLabel="Center map on my location"
        accessibilityRole="button"
      >
        <Text style={styles.recenterIcon}>◎</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    position: 'relative',
  },
  recenterButton: {
    position: 'absolute',
    bottom: Spacing.lg + 56,
    right: Spacing.md,
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.bgElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  recenterPressed: {
    backgroundColor: Colors.bgElevatedHi,
  },
  recenterIcon: {
    color: Colors.accent,
    fontSize: 22,
    fontWeight: '700',
  },
});
