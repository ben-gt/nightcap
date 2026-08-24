import { Stack } from 'expo-router';
import { Colors } from '@/constants/theme';
import AuthGate from '@/components/AuthGate';

export default function AdminLayout() {
  return (
    <AuthGate
      icon="storefront"
      title="Sign in to manage your place"
      message="Hosting and listing both need an account — sign in with your phone or a passkey and you're straight back here."
      showBack
    >
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Colors.bgElevated },
          headerTintColor: Colors.textHi,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: Colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Host' }} />
        <Stack.Screen name="new" options={{ title: 'List your place' }} />
        <Stack.Screen name="property/[id]" options={{ title: 'Your place' }} />
        <Stack.Screen name="calendar" options={{ title: 'Calendar' }} />
        <Stack.Screen name="money" options={{ title: 'Money' }} />
      </Stack>
    </AuthGate>
  );
}
