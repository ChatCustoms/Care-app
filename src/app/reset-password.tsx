import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebContentColumn } from '@/constants/theme';
import { toCalmAuthMessage } from '@/features/auth/auth-error-messages';
import { useSession } from '@/features/auth/session-provider';

// Lives outside the (auth) and (app) groups because their guards don't fit: the
// emailed link has already signed the person in by the time they get here.
export default function ResetPasswordScreen() {
  const { session, updatePassword } = useSession();
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDone, setIsDone] = useState(false);

  const canSubmit = password.length > 0 && confirmation.length > 0 && !isSubmitting;

  const handleSubmit = async () => {
    setErrorMessage(null);
    if (password !== confirmation) {
      setErrorMessage("Those passwords don't match. Please try again.");
      return;
    }
    setIsSubmitting(true);
    const { error } = await updatePassword(password);
    setIsSubmitting(false);
    if (error) {
      setErrorMessage(toCalmAuthMessage(error));
      return;
    }
    setIsDone(true);
  };

  const renderContent = () => {
    if (isDone) {
      return (
        <>
          <ThemedText type="title" accessibilityRole="header">
            Password updated
          </ThemedText>
          <ThemedText type="default">Use your new password the next time you sign in.</ThemedText>
          <PrimaryButton title="Continue" onPress={() => router.replace('/')} />
        </>
      );
    }

    if (!session) {
      return (
        <>
          <ThemedText type="title" accessibilityRole="header">
            Link expired
          </ThemedText>
          <ThemedText type="default">
            This password link has expired or was already used. You can ask for a new one.
          </ThemedText>
          <Link href="/forgot-password">
            <ThemedText type="linkPrimary">Send a new link</ThemedText>
          </Link>
          <Link href="/sign-in">
            <ThemedText type="link">Back to sign in</ThemedText>
          </Link>
        </>
      );
    }

    return (
      <>
        <ThemedText type="title" accessibilityRole="header">
          New Password
        </ThemedText>
        <ThemedText type="default" themeColor="textSecondary">
          Choose a new password for {session.user.email}.
        </ThemedText>
        <ThemedView style={styles.form}>
          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
            autoComplete="new-password"
          />
          <TextField
            label="Repeat new password"
            value={confirmation}
            onChangeText={setConfirmation}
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
            title="Save Password"
            onPress={handleSubmit}
            disabled={!canSubmit}
            isLoading={isSubmitting}
          />
        </ThemedView>
      </>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>{renderContent()}</SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    ...WebContentColumn,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  form: {
    gap: Spacing.three,
  },
});
