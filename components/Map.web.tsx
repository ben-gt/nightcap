import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, ThemeName } from '@/constants/theme';
import { Listing } from '@/types';

// Carto raster tiles in both palettes; the layer swaps in place on toggle.
const TILE_URLS: Record<ThemeName, string> = {
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
};
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>';

/**
 * Leaflet control styling. Colours are var(--rr-*) references, so the one
 * stylesheet follows the active theme with no re-injection.
 */
const CONTROL_CSS = `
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

/** A listing plus an optional pin label ("$55+" when a property has more room prices). */
export type PinListing = Listing & { pinLabel?: string };

interface MapProps {
  listings: PinListing[];
  onMarkerPress: (listing: Listing) => void;
  /** The active theme, for the tile layer (pin colours theme via CSS vars). */
  theme: ThemeName;
  /** Real device position (from useGeolocation) — drawn as the blue dot. */
  userLocation?: { latitude: number; longitude: number } | null;
  initialCenter?: [number, number];
  initialZoom?: number;
  /** Fired once the first map tiles have rendered (or after a fallback timeout). */
  onReady?: () => void;
  /** Fly to a point; `nonce` lets the same point be re-focused. */
  focus?: { latitude: number; longitude: number; nonce: number } | null;
}

const GEOLOCATION_ZOOM = 9;
const READY_FALLBACK_MS = 6000;

function createPriceIcon(L: any, label: string, available: boolean) {
  const textColor = available ? Colors.accent : Colors.textLo;
  const borderColor = available ? Colors.pinBorder : Colors.pinBorderMuted;
  const opacity = available ? '1' : '0.7';

  return L.divIcon({
    className: 'rr-marker',
    html: `<div style="
      background: ${Colors.bgElevated};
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
    ">${label}</div>`,
    iconSize: [52, 24],
    iconAnchor: [26, 12],
  });
}

function createYouAreHereIcon(L: any) {
  return L.divIcon({
    className: 'rr-marker rr-you',
    html: `<div style="
      width: 16px; height: 16px;
      background: ${Colors.blue};
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 0 0 6px rgba(59,130,246,0.25), 0 2px 8px rgba(0,0,0,0.4);
    "></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

function injectControlCSS() {
  if (document.getElementById('rr-leaflet-css')) return;
  const style = document.createElement('style');
  style.id = 'rr-leaflet-css';
  style.textContent = CONTROL_CSS;
  document.head.appendChild(style);
}

export default function Map({
  listings,
  onMarkerPress,
  theme,
  userLocation,
  initialCenter = [-30.0, 135.0],
  initialZoom = 5,
  onReady,
  focus,
}: MapProps) {
  const mapRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const [leaflet, setLeaflet] = useState<any>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const themeRef = useRef(theme);
  themeRef.current = theme;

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

      injectControlCSS();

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

      // Tiles for the theme active at init; theme flips swap the URL in place.
      // The screen shows a loading state until they have drawn (or until the
      // fallback fires, so a slow tile CDN can't hide the map).
      const tiles = L.tileLayer(TILE_URLS[themeRef.current], { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
      tilesRef.current = tiles;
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

  // Swap the tile layer when the theme flips (no reload, no layout change).
  useEffect(() => {
    tilesRef.current?.setUrl(TILE_URLS[theme]);
  }, [theme]);

  // Fly to a requested point (search pick or "near me")
  useEffect(() => {
    if (!mapRef.current || !focus) return;
    mapRef.current.setView([focus.latitude, focus.longitude], GEOLOCATION_ZOOM, { animate: true });
  }, [focus]);

  // Draw/update the you-are-here dot from the REAL fix passed in. No fix, no
  // dot — the map never pretends to know where the user is.
  useEffect(() => {
    if (!mapRef.current || !leaflet) return;
    if (!userLocation) {
      if (userMarkerRef.current) {
        mapRef.current.removeLayer(userMarkerRef.current);
        userMarkerRef.current = null;
      }
      return;
    }
    const latLng = [userLocation.latitude, userLocation.longitude];
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(latLng);
    } else {
      userMarkerRef.current = leaflet
        .marker(latLng, {
          icon: createYouAreHereIcon(leaflet),
          interactive: false,
          zIndexOffset: 1000,
        })
        .addTo(mapRef.current);
    }
  }, [userLocation, leaflet]);

  // Update listing markers without removing the user location dot
  useEffect(() => {
    if (!mapRef.current || !leaflet) return;

    const map = mapRef.current;

    map.eachLayer((layer: any) => {
      if (layer instanceof leaflet.Marker && layer !== userMarkerRef.current) {
        map.removeLayer(layer);
      }
    });

    listings.forEach((listing) => {
      const marker = leaflet
        .marker([listing.latitude, listing.longitude], {
          icon: createPriceIcon(leaflet, listing.pinLabel ?? `$${listing.pricePerNight}`, listing.available),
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    position: 'relative',
  },
});
