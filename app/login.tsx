import { useState } from 'react';
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  createCode,
  consumeCode,
  resendCode,
  clearLoginAttemptInfo,
} from 'supertokens-web-js/recipe/passwordless';
import { useAuth } from '@/contexts/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { Colors, FontSize, Spacing } from '@/constants/theme';

type Step = 'phone' | 'otp';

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

export default function LoginScreen() {
  const { refreshUser } = useAuth();
  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sentTo = normalisePhone(phone);

  function finish() {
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
        finish();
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
            name={step === 'phone' ? 'call' : 'keypad'}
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
              <Pressable onPress={handleResend} disabled={busy}>
                <Text style={styles.link}>Resend code</Text>
              </Pressable>
              <Pressable onPress={handleChangeNumber} disabled={busy}>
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
});
