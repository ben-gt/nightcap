import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { TamaguiProvider, Theme } from 'tamagui';
import config from '../tamagui.config';
import { Colors } from '@/constants/theme';
import { AuthProvider } from '@/contexts/auth';
import { ThemeProvider, useTheme } from '@/contexts/theme';
import ToastHost from '@/components/Toast';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

/** Status bar icons follow the active theme (light icons on dark, and vice versa). */
function ThemedStatusBar() {
  const { theme } = useTheme();
  return <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'Inter-Regular': require('../assets/fonts/Inter-Regular.ttf'),
    'Inter-Medium': require('../assets/fonts/Inter-Medium.ttf'),
    'Inter-SemiBold': require('../assets/fonts/Inter-SemiBold.ttf'),
    'Inter-Bold': require('../assets/fonts/Inter-Bold.ttf'),
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <TamaguiProvider config={config} defaultTheme="dark">
        <Theme name="dark">
          <ThemeProvider>
          <AuthProvider>
            <ThemedStatusBar />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: Colors.bgElevated },
                headerTintColor: Colors.textHi,
                headerTitleStyle: { fontWeight: '700', fontFamily: 'Inter-Bold' },
                contentStyle: { backgroundColor: Colors.bg },
                animation: 'slide_from_right',
              }}
            >
              {/* `title` is what the back arrow on pushed screens announces ("Home, back"). */}
              <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Home" }} />
              <Stack.Screen name="login" options={{ title: 'Sign In' }} />
              <Stack.Screen name="listing/[id]" options={{ title: 'Details' }} />
              <Stack.Screen name="booking/[id]" options={{ title: 'Reserve a room' }} />
              {/* Back affordance is decided per-instance inside the screen: none right after reserving. */}
              <Stack.Screen name="confirmation/[id]" options={{ title: 'Your stay' }} />
              <Stack.Screen name="terms" options={{ title: 'Terms of Service' }} />
              <Stack.Screen name="privacy" options={{ title: 'Privacy Policy' }} />
              <Stack.Screen name="admin" options={{ headerShown: false }} />
            </Stack>
            <ToastHost />
          </AuthProvider>
          </ThemeProvider>
        </Theme>
      </TamaguiProvider>
    </GestureHandlerRootView>
  );
}
