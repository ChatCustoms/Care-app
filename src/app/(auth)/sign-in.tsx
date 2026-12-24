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

export default function SignInScreen() {
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canSubmit = email.trim().length > 0 && password.length > 0 && !isSubmitting;

  const handleSubmit = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    if (error) {
      setErrorMessage(toCalmAuthMessage(error));
      setIsSubmitting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader eyebrow="MaddieLog" title="Sign In" />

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
            textContentType="password"
            autoComplete="current-password"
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
            title="Sign In"
            onPress={handleSubmit}
            disabled={!canSubmit}
            isLoading={isSubmitting}
          />
        </CareCard>

        <TextLink href="/forgot-password" title="Forgot password?" />
        <TextLink href="/sign-up" title="Don't have an account? Sign up" />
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
