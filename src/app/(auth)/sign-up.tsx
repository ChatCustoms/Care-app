import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CareCard } from '@/components/care-card';
import { PrimaryButton } from '@/components/primary-button';
import { ScreenHeader } from '@/components/screen-header';
import { TextLink } from '@/components/text-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebFormColumn } from '@/constants/theme';
import { toCalmAuthMessage } from '@/features/auth/auth-error-messages';
import { useSession } from '@/features/auth/session-provider';

export default function SignUpScreen() {
  const { signUp } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !isSubmitting;

  const handleSubmit = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    const { error, needsEmailConfirmation: needsConfirmation } = await signUp(
      email.trim(),
      password
    );
    if (error) {
      setErrorMessage(toCalmAuthMessage(error));
      setIsSubmitting(false);
      return;
    }
    if (needsConfirmation) {
      setNeedsEmailConfirmation(true);
    }
  };

  if (needsEmailConfirmation) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <ScreenHeader eyebrow="MaddieLog" title="Check your email" />
          <ThemedText type="default">
            We sent a confirmation link to {email.trim()}. Confirm your email, then sign in.
          </ThemedText>
          <TextLink href="/sign-in" title="Back to sign in" />
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader eyebrow="MaddieLog" title="Create Account" />

        <CareCard>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
            onSubmitEditing={() => {
              if (canSubmit) handleSubmit();
            }}
          />
          {errorMessage ? (
            <ThemedText type="small" themeColor="statusCritical">
              {errorMessage}
            </ThemedText>
          ) : null}
          <PrimaryButton
            title="Sign Up"
            onPress={handleSubmit}
            disabled={!canSubmit}
            isLoading={isSubmitting}
          />
        </CareCard>

        <TextLink href="/sign-in" title="Already have an account? Sign in" />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    ...WebFormColumn,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
});
