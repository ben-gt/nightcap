import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/contexts/auth';
import { useStore } from '@/store';
import Button from '@/components/ui/Button';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';

interface AuthGateProps {
  children: React.ReactNode;
  requireVendor?: boolean;
  /** Icon for the signed-out state — pick one that says what's behind the gate. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Headline for the signed-out state, e.g. "Sign in to see your stays". */
  title?: string;
  /** Explains what the user gets by signing in. */
  message?: string;
  /** Show a "Go back" link (for pushed screens; tabs should leave this off). */
  showBack?: boolean;
}

export default function AuthGate({
  children,
  requireVendor,
  icon = 'lock-closed',
  title = 'Sign in to continue',
  message = 'Sign in with your phone or a passkey — it only takes a moment, and new accounts are created on the spot.',
  showBack,
}: AuthGateProps) {
  const { isAuthenticated, isLoading, login, authError } = useAuth();
  const user = useStore((s) => s.user);
  const router = useRouter();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.accent} />
        <Text style={styles.loadingText}>Checking your session…</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <View style={styles.centered} testID="auth-gate">
        <View style={styles.iconWrap}>
          <Ionicons name={icon} size={32} color={Colors.accent} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{message}</Text>
        {authError && <Text style={styles.error}>{authError}</Text>}
        <Button
          title="Sign in"
          onPress={login}
          size="lg"
          style={{ marginTop: Spacing.lg, alignSelf: 'stretch' }}
        />
        {showBack && (
          <Button
            title="Go back"
            variant="ghost"
            size="sm"
            onPress={() => router.back()}
            style={{ marginTop: Spacing.sm }}
          />
        )}
      </View>
    );
  }

  if (requireVendor && !user?.isVendor) {
    return (
      <View style={styles.centered}>
        <Ionicons name="storefront" size={32} color={Colors.textLo} />
        <Text style={styles.title}>Hosts only</Text>
        <Text style={styles.subtitle}>
          This area is for accounts that manage a property.
        </Text>
        <Button
          title="Go back"
          variant="ghost"
          size="sm"
          onPress={() => router.back()}
          style={{ marginTop: Spacing.lg }}
        />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: Colors.bg,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    color: Colors.textHi,
    fontSize: FontSize.h1,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: Colors.textMid,
    fontSize: FontSize.body,
    textAlign: 'center',
    marginTop: Spacing.sm,
    lineHeight: 24,
  },
  error: {
    color: Colors.danger,
    fontSize: FontSize.label,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  loadingText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
    marginTop: Spacing.md,
  },
});
