import { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { Colors, FontSize, Spacing } from '@/constants/theme';

type Mode = 'signin' | 'signup';

export default function SignInScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const {
    signIn,
    signUp,
    signInWithPasskey,
    passkeysSupported,
    isLoading,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<Mode>(params.mode === 'signup' ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const isSignUp = mode === 'signup';
  const canSubmit =
    email.trim().length > 0 && password.length >= 8 && (!isSignUp || name.trim().length > 0);

  async function handleSubmit() {
    const ok = isSignUp
      ? await signUp(name.trim(), email.trim(), password)
      : await signIn(email.trim(), password);
    if (ok) router.back();
  }

  async function handlePasskey() {
    const ok = await signInWithPasskey();
    if (ok) router.back();
  }

  function switchMode(next: Mode) {
    setMode(next);
    clearAuthError();
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.logoMark}>
          <Ionicons name="moon" size={32} color={Colors.accent} />
        </View>
        <Text style={styles.title}>{isSignUp ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.subtitle}>
          {isSignUp
            ? 'Book rooms, save favourites, unlock doors.'
            : 'Sign in to manage your bookings.'}
        </Text>

        <View style={styles.form}>
          {isSignUp && (
            <Input
              label="Full Name"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="name"
              placeholder="Jane Doe"
            />
          )}
          <Input
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            placeholder="you@example.com"
          />
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            placeholder={isSignUp ? 'At least 8 characters' : 'Your password'}
          />

          {authError && <Text style={styles.error}>{authError}</Text>}

          <Button
            title={isSignUp ? 'Create Account' : 'Sign In'}
            onPress={handleSubmit}
            loading={isLoading}
            disabled={!canSubmit}
            size="lg"
            style={{ marginTop: Spacing.sm }}
          />

          {!isSignUp && passkeysSupported && (
            <>
              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>
              <Button
                title="Sign in with a passkey"
                variant="outline"
                onPress={handlePasskey}
                disabled={isLoading}
                size="lg"
              />
            </>
          )}
        </View>

        <Pressable
          onPress={() => switchMode(isSignUp ? 'signin' : 'signup')}
          style={styles.switchRow}
        >
          <Text style={styles.switchText}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <Text style={styles.switchLink}>{isSignUp ? 'Sign in' : 'Create one'}</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.accentMuted,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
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
    marginBottom: Spacing.xl,
  },
  form: {
    alignSelf: 'stretch',
  },
  error: {
    color: Colors.danger,
    fontSize: FontSize.label,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginVertical: Spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    color: Colors.textLo,
    fontSize: FontSize.caption,
    textTransform: 'uppercase',
  },
  switchRow: {
    marginTop: Spacing.xl,
    alignItems: 'center',
  },
  switchText: {
    color: Colors.textMid,
    fontSize: FontSize.label,
  },
  switchLink: {
    color: Colors.accent,
    fontWeight: '600',
  },
});
