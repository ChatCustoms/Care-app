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

export default function ForgotPasswordScreen() {
  const { requestPasswordReset } = useSession();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSent, setIsSent] = useState(false);

  const canSubmit = email.trim().length > 0 && !isSubmitting;

  const handleSubmit = async () => {
    setErrorMessage(null);
    setIsSubmitting(true);
    const { error } = await requestPasswordReset(email.trim());
    setIsSubmitting(false);
    if (error) {
      setErrorMessage(toCalmAuthMessage(error));
      return;
    }
    setIsSent(true);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        {isSent ? (
          <>
            <ScreenHeader eyebrow="MaddieLog" title="Check your email" />
            {/* Worded the same whether or not the account exists, so this page
                can't be used to find out who has one. */}
            <ThemedText type="default">
              If {email.trim()} has an account, a link to choose a new password is on its way. It
              opens in your browser.
            </ThemedText>
          </>
        ) : (
          <>
            <ScreenHeader
              eyebrow="MaddieLog"
              title="Forgot Password"
              subtitle="Enter your email and we'll send you a link to choose a new password."
            />
            <CareCard>
              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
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
                title="Send Link"
                onPress={handleSubmit}
                disabled={!canSubmit}
                isLoading={isSubmitting}
              />
            </CareCard>
          </>
        )}

        <TextLink href="/sign-in" title="Back to sign in" />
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
