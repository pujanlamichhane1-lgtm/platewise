/**
 * Sign in with email. Supabase emails a one-time code; the person types it in.
 * No passwords to remember, and it works in Expo Go (no links to open).
 * New emails get an account automatically.
 */

import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Button, Field, Screen, T } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { sendSignInCode } from '@/lib/supabase';
import { useApp } from '@/state/app-store';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/rate limit|too many|security purposes/i.test(msg)) return 'Too many codes requested. Please wait a minute and try again.';
  if (/expired|invalid|token/i.test(msg)) return "That code didn't work. Check it, or ask for a new one.";
  if (/network|fetch/i.test(msg)) return 'No internet connection. Please try again.';
  return 'Something went wrong. Please try again.';
}

export default function SignInScreen() {
  const { signIn, profile } = useApp();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestCode = async () => {
    setBusy(true);
    setError(null);
    try {
      await sendSignInCode(email);
      setStep('code');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const confirmCode = async () => {
    setBusy(true);
    setError(null);
    try {
      const { hasProfile } = await signIn(email, code);
      router.replace(hasProfile ? '/' : '/onboarding');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      {step === 'email' ? (
        <>
          <T variant="title">Sign in</T>
          <T variant="muted">
            Save your diary to your account so it's backed up and on all your phones. We'll email you a code. No password
            needed.
          </T>
          {profile ? (
            <T variant="small">Everything you've already logged on this phone will be added to your account.</T>
          ) : null}
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
          />
          {error ? <T style={{ color: Colors.danger }}>{error}</T> : null}
          {busy ? (
            <ActivityIndicator color={Colors.brand} />
          ) : (
            <Button label="Email me a code" onPress={requestCode} disabled={!EMAIL_RE.test(email.trim())} />
          )}
        </>
      ) : (
        <>
          <T variant="title">Check your email</T>
          <T variant="muted">We sent a code to {email.trim()}. It can take a minute to arrive, so check your spam folder too.</T>
          <Field
            label="Code"
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={10}
          />
          {error ? <T style={{ color: Colors.danger }}>{error}</T> : null}
          {busy ? (
            <ActivityIndicator color={Colors.brand} />
          ) : (
            <>
              <Button label="Sign in" onPress={confirmCode} disabled={code.length < 6} />
              <Button label="Use a different email" kind="secondary" onPress={() => { setStep('email'); setCode(''); setError(null); }} />
              <Button label="Send a new code" kind="secondary" onPress={requestCode} />
            </>
          )}
        </>
      )}
    </Screen>
  );
}
