import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  createCode,
  consumeCode,
  resendCode,
  clearLoginAttemptInfo,
} from 'supertokens-web-js/recipe/passwordless';
import WebAuthn from 'supertokens-web-js/recipe/webauthn';
import { useAuth } from '@/contexts/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { toast } from '@/components/Toast';
import { Colors, FontSize, Spacing } from '@/constants/theme';

type Step = 'phone' | 'otp' | 'passkey';

/**
 * Turn a WebAuthn failure into something a person can act on. `error` is the
 * DOMException thrown by navigator.credentials.create/get.
 */
function describePasskeyError(error: any, verb: 'create' | 'use'): string {
  const name = error?.name;
  if (name === 'NotAllowedError') {
    return `The passkey prompt was cancelled or timed out. Tap "${verb === 'create' ? 'Create a passkey' : 'Sign in with a passkey'}" to try again.`;
  }
  if (name === 'InvalidStateError') {
    return 'This device already has a passkey for that account. Use "Sign in with a passkey" instead.';
  }
  if (name === 'SecurityError') {
    return 'Passkeys only work on the site\'s real domain over HTTPS.';
  }
  if (name === 'NotSupportedError') {
    return 'This device or browser doesn\'t support passkeys. Use phone sign-in instead.';
  }
  return `Your device couldn\'t ${verb} the passkey${name ? ` (${name})` : ''}. Please try again.`;
}

/**
 * Light E.164 normalisation for Australian-style input:
 * "0412 345 678" -> "+61412345678", "61412345678" -> "+61412345678".
 */
function normalisePhone(input: string): string {
  const cleaned = input.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('0')) return `+61${cleaned.slice(1)}`;
  return `+${cleaned}`;
}

/**
 * Shown wherever an account can be created. Both sign-in paths create an
 * account on first use, so both the phone and passkey steps render this.
 */
function ConsentNotice() {
  return (
    <Text style={styles.consent}>
      By continuing you agree to our{' '}
      <Link href="/terms" style={styles.consentLink}>
        Terms
      </Link>{' '}
      and{' '}
      <Link href="/privacy" style={styles.consentLink}>
        Privacy Policy
      </Link>
      .
    </Text>
  );
}

export default function LoginScreen() {
  const { refreshUser, isAuthenticated } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [step, setStep] = useState<Step>(params.mode === 'passkey' ? 'passkey' : 'phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [passkeySupport, setPasskeySupport] = useState<'unknown' | 'yes' | 'no'>('unknown');

  const sentTo = normalisePhone(phone);

  useEffect(() => {
    if (step !== 'passkey' || passkeySupport !== 'unknown') return;
    (async () => {
      try {
        const res = await WebAuthn.doesBrowserSupportWebAuthn({ userContext: {} });
        setPasskeySupport(res.status === 'OK' && res.browserSupportsWebauthn ? 'yes' : 'no');
      } catch {
        setPasskeySupport('no');
      }
    })();
  }, [step, passkeySupport]);

  useEffect(() => {
    if (step === 'passkey' && passkeySupport === 'no') {
      setError("This browser doesn't support passkeys. Sign in with your phone instead.");
    }
  }, [step, passkeySupport]);

  /**
   * Leave the login screen and tell the user it worked. Without this the app
   * just lands back on the map with no sign anything happened.
   */
  function finish(kind: 'signed-in' | 'account-created') {
    if (kind === 'account-created') {
      toast.show('Welcome to Roadside Rooms', 'Your account is ready. Find a room and reserve it in a tap.');
    } else {
      toast.show('Signed in', 'Your stays and door codes are ready when you need them.');
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile');
    }
  }

  async function handleSendCode() {
    const phoneNumber = normalisePhone(phone);
    if (phoneNumber.length < 8) {
      setError('Enter a valid phone number.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await createCode({ phoneNumber });
      if (res.status === 'OK') {
        setCode('');
        setStep('otp');
      } else {
        setError('Sign in is not allowed for this number.');
      }
    } catch (e: any) {
      setError(e?.isSuperTokensGeneralError ? e.message : 'Could not send the code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify() {
    if (!code.trim()) {
      setError('Enter the code you received.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await consumeCode({ userInputCode: code.trim() });
      if (res.status === 'OK') {
        await refreshUser();
        finish(res.createdNewRecipeUser ? 'account-created' : 'signed-in');
        return;
      }
      if (res.status === 'INCORRECT_USER_INPUT_CODE_ERROR') {
        const left =
          res.maximumCodeInputAttempts - res.failedCodeInputAttemptCount;
        setError(`Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.`);
      } else if (res.status === 'EXPIRED_USER_INPUT_CODE_ERROR') {
        setError('That code has expired. Resend and try again.');
      } else {
        // RESTART_FLOW_ERROR or SIGN_IN_UP_NOT_ALLOWED
        await clearLoginAttemptInfo();
        setStep('phone');
        setError('Something went wrong. Please request a new code.');
      }
    } catch (e: any) {
      setError(e?.isSuperTokensGeneralError ? e.message : 'Could not verify the code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setBusy(true);
    setError(null);
    try {
      const res = await resendCode();
      if (res.status === 'RESTART_FLOW_ERROR') {
        await clearLoginAttemptInfo();
        setStep('phone');
        setError('Session expired. Please enter your number again.');
      }
    } catch {
      setError('Could not resend the code.');
    } finally {
      setBusy(false);
    }
  }

  function switchTo(next: Step) {
    setError(null);
    setStep(next);
  }

  function validEmail(): string | null {
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Enter a valid email address.');
      return null;
    }
    return value;
  }

  /**
   * Create a passkey (a new email-identified account). Passkey accounts are
   * separate from phone accounts: the self-hosted SuperTokens core does not
   * license account linking, so there is no "add a passkey to my phone account".
   */
  async function handleCreatePasskey() {
    const value = validEmail();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const res = await WebAuthn.registerCredentialWithSignUp({ email: value, userContext: {} });
      switch (res.status) {
        case 'OK':
          await refreshUser();
          finish('account-created');
          return;
        case 'WEBAUTHN_NOT_SUPPORTED':
          setError("This browser doesn't support passkeys. Sign in with your phone instead.");
          return;
        case 'AUTHENTICATOR_ALREADY_REGISTERED':
          setError('This device already has a passkey for that email. Use "Sign in with a passkey" instead.');
          return;
        case 'FAILED_TO_REGISTER_USER':
          setError(describePasskeyError(res.error, 'create'));
          return;
        case 'EMAIL_ALREADY_EXISTS_ERROR':
          setError('An account with that email already exists. Use "Sign in with a passkey" instead.');
          return;
        case 'INVALID_EMAIL_ERROR':
          setError('Enter a valid email address.');
          return;
        case 'SIGN_UP_NOT_ALLOWED':
          setError(res.reason);
          return;
        case 'GENERAL_ERROR':
          setError(res.message);
          return;
        default:
          // OPTIONS_NOT_FOUND / INVALID_OPTIONS / INVALID_CREDENTIALS / INVALID_AUTHENTICATOR
          setError(`Could not create the passkey (${(res as any).status}). Please try again.`);
      }
    } catch (e: any) {
      setError(e?.isSuperTokensGeneralError ? e.message : 'Could not create the passkey. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  /** Sign in with an existing passkey (discoverable credential; email optional). */
  async function handlePasskeySignIn() {
    setBusy(true);
    setError(null);
    try {
      // The email field is only a hint: if given, tell the user early when no
      // passkey account exists for it rather than showing an empty OS prompt.
      const hint = email.trim().toLowerCase();
      if (hint) {
        const exists = await WebAuthn.getEmailExists({ email: hint, userContext: {} });
        if (exists.status === 'OK' && !exists.exists) {
          setError('No passkey account found for that email. Create one below.');
          return;
        }
      }
      const res = await WebAuthn.authenticateCredentialWithSignIn({ userContext: {} });
      switch (res.status) {
        case 'OK':
          await refreshUser();
          finish('signed-in');
          return;
        case 'WEBAUTHN_NOT_SUPPORTED':
          setError("This browser doesn't support passkeys. Sign in with your phone instead.");
          return;
        case 'FAILED_TO_AUTHENTICATE_USER':
          setError(describePasskeyError(res.error, 'use'));
          return;
        case 'INVALID_CREDENTIALS_ERROR':
          setError("That passkey isn't registered with Roadside Rooms (or was removed). Create a new one below.");
          return;
        case 'SIGN_IN_NOT_ALLOWED':
          setError(res.reason);
          return;
        case 'GENERAL_ERROR':
          setError(res.message);
          return;
        default:
          setError(`Could not sign in with the passkey (${(res as any).status}). Please try again.`);
      }
    } catch (e: any) {
      setError(e?.isSuperTokensGeneralError ? e.message : 'Could not sign in with the passkey. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleChangeNumber() {
    await clearLoginAttemptInfo();
    setCode('');
    setStep('phone');
    setError(null);
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <View style={styles.logoMark}>
          <Ionicons
            name={step === 'phone' ? 'call' : step === 'otp' ? 'keypad' : 'finger-print'}
            size={32}
            color={Colors.accent}
          />
        </View>

        {step === 'phone' ? (
          <>
            <Text style={styles.title}>Sign in with your phone</Text>
            <Text style={styles.subtitle}>
              We&apos;ll send you a one-time code.{'\n'}New here? This also creates your account.
            </Text>
            <Input
              label="Phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoCapitalize="none"
              autoFocus
              placeholder="+61 412 345 678"
              containerStyle={styles.input}
              onSubmitEditing={handleSendCode}
            />
            <Button
              title="Send Code"
              onPress={handleSendCode}
              loading={busy}
              size="lg"
              style={styles.primaryBtn}
            />
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>
            <Button
              title="Use a passkey instead"
              onPress={() => switchTo('passkey')}
              variant="outline"
              size="lg"
              disabled={busy}
              style={styles.primaryBtn}
            />
            <ConsentNotice />
          </>
        ) : step === 'passkey' ? (
          <>
            <Text style={styles.title}>Use a passkey</Text>
            <Text style={styles.subtitle}>
              Sign in with Touch ID, Face ID, Windows Hello or your phone.{'\n'}
              New here? Enter your email to create a passkey.
            </Text>
            {isAuthenticated && (
              <Text style={styles.warning}>
                You&apos;re already signed in. Passkey accounts are separate from phone
                accounts — signing in or creating a passkey here switches you to that
                account.
              </Text>
            )}
            <Button
              title="Sign in with a passkey"
              onPress={handlePasskeySignIn}
              loading={busy}
              disabled={passkeySupport === 'no'}
              size="lg"
              style={styles.primaryBtn}
            />
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>new passkey</Text>
              <View style={styles.dividerLine} />
            </View>
            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              placeholder="you@example.com"
              containerStyle={styles.input}
              onSubmitEditing={handleCreatePasskey}
            />
            <Button
              title="Create a passkey"
              onPress={handleCreatePasskey}
              loading={busy}
              disabled={passkeySupport === 'no'}
              variant="outline"
              size="lg"
              style={styles.primaryBtn}
            />
            <ConsentNotice />
            <View style={styles.secondaryRow}>
              <Pressable onPress={() => switchTo('phone')} disabled={busy} style={styles.linkPressable} accessibilityRole="button">
                <Text style={styles.link}>Use phone instead</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.title}>Enter your code</Text>
            <Text style={styles.subtitle}>
              We sent a one-time code to{'\n'}
              <Text style={styles.phoneHighlight}>{sentTo}</Text>
            </Text>
            <Input
              label="One-time code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoCapitalize="none"
              autoFocus
              placeholder="123456"
              containerStyle={styles.input}
              onSubmitEditing={handleVerify}
            />
            <Button
              title="Verify & Sign In"
              onPress={handleVerify}
              loading={busy}
              size="lg"
              style={styles.primaryBtn}
            />
            <View style={styles.secondaryRow}>
              <Pressable onPress={handleResend} disabled={busy} style={styles.linkPressable} accessibilityRole="button">
                <Text style={styles.link}>Resend code</Text>
              </Pressable>
              <Pressable onPress={handleChangeNumber} disabled={busy} style={styles.linkPressable} accessibilityRole="button">
                <Text style={styles.link}>Change number</Text>
              </Pressable>
            </View>
          </>
        )}

        {error && <Text style={styles.error}>{error}</Text>}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  inner: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.xl,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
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
    lineHeight: 24,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  phoneHighlight: {
    color: Colors.textHi,
    fontWeight: '600',
  },
  input: {
    marginBottom: Spacing.md,
  },
  primaryBtn: {
    alignSelf: 'stretch',
  },
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.lg,
  },
  linkPressable: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  link: {
    color: Colors.accent,
    fontSize: FontSize.label,
    fontWeight: '600',
  },
  error: {
    color: Colors.danger,
    fontSize: FontSize.label,
    textAlign: 'center',
    marginTop: Spacing.md,
  },
  warning: {
    color: Colors.warning,
    fontSize: FontSize.label,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  consent: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: Spacing.lg,
  },
  consentLink: {
    color: Colors.accent,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.border,
  },
  dividerText: {
    color: Colors.textLo,
    fontSize: FontSize.small,
    marginHorizontal: Spacing.md,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
});
