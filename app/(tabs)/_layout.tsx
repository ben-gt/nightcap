import { Tabs } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore, selectIsHost } from '@/store';
import { Colors } from '@/constants/theme';

const TAB_ICON_SIZE = 24;

/**
 * The one brand mark used in-app: the shield-and-pin from the app icon plus
 * the wordmark, sitting where every other tab's title sits (x = 16).
 */
function BrandTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header">
      <Image
        source={require('@/assets/images/icon.png')}
        style={{ width: 36, height: 36, resizeMode: 'contain' }}
        accessibilityLabel="Roadside Rooms"
      />
      <Text
        style={{ color: Colors.textHi, fontSize: 20, fontWeight: '700', fontFamily: 'Inter-Bold', letterSpacing: 0.2 }}
        testID="brand-title"
      >
        Roadside Rooms
      </Text>
    </View>
  );
}

export default function TabLayout() {
  // Hosts and guests are different people: the Host tab exists only for
  // accounts that actually host — they own a property (created via the
  // listing flow) or hold a server-granted vendor/admin role. Guests, signed
  // in or not, never see it; their way in is "List your place" on Profile.
  // Someone who is both keeps all the guest tabs alongside Host.
  const showHostTab = useStore(selectIsHost);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textLo,
        // 12px is the floor for rendered text; the RN default here is 10.
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: {
          backgroundColor: Colors.bgElevated,
          borderTopWidth: 1,
          borderTopColor: Colors.border,
        },
        headerStyle: { backgroundColor: Colors.bgElevated },
        headerTintColor: Colors.textHi,
        headerTitleStyle: { fontWeight: '700' },
        headerTitleAlign: 'left',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Explore',
          headerTitle: () => <BrandTitle />,
          tabBarLabel: 'Explore',
          tabBarIcon: ({ color }) => (
            <Ionicons name="map" size={TAB_ICON_SIZE} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="listings"
        options={{
          title: 'Browse',
          tabBarIcon: ({ color }) => (
            <Ionicons name="bed" size={TAB_ICON_SIZE} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'Stays',
          tabBarIcon: ({ color }) => (
            <Ionicons name="receipt" size={TAB_ICON_SIZE} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="vendor"
        options={{
          title: 'Host',
          tabBarIcon: ({ color }) => (
            <Ionicons name="storefront" size={TAB_ICON_SIZE} color={color} />
          ),
          // `href: null` removes the tab (and its route) for guests.
          href: showHostTab ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => (
            <Ionicons name="person" size={TAB_ICON_SIZE} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
