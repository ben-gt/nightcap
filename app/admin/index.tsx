import { Redirect } from 'expo-router';

/**
 * The Host tab (app/(tabs)/vendor.tsx) is the host's home now; /admin only
 * hosts the sub-screens (new listing, property, calendar, money). Anyone
 * landing on /admin directly is sent to the tab.
 */
export default function AdminIndexRedirect() {
  return <Redirect href="/(tabs)/vendor" />;
}
