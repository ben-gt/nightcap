import { useCallback, useEffect, useState } from 'react';
import { useStore } from '@/store';

export type GeoStatus = 'idle' | 'locating' | 'located' | 'denied' | 'unavailable' | 'timeout';

// Honest messages for every failure mode. On failure the app keeps the
// default region — it never invents a position.
const GEO_ERRORS: Partial<Record<GeoStatus, string>> = {
  denied: 'Location is blocked for this site, so distances are hidden. Allow location in your browser to see what’s nearby.',
  unavailable: 'Your location couldn’t be determined. Showing the default area instead.',
  timeout: 'Finding your location took too long. Try again.',
};

/**
 * Browser geolocation with explicit states. The position is written to the
 * shared store (`userLocation`) so distances and map recentring everywhere
 * use the one real fix.
 */
export function useGeolocation() {
  const location = useStore((s) => s.userLocation);
  const setUserLocation = useStore((s) => s.setUserLocation);
  const [status, setStatus] = useState<GeoStatus>(location ? 'located' : 'idle');

  const locate = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setStatus('located');
      },
      (err) => {
        setStatus(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }, [setUserLocation]);

  // If the site already holds permission, fetch the position silently on
  // mount — no prompt can appear in that state.
  useEffect(() => {
    if (location) return;
    let cancelled = false;
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    nav?.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => {
        if (!cancelled && p.state === 'granted') locate();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { location, status, error: GEO_ERRORS[status] ?? null, locate };
}
