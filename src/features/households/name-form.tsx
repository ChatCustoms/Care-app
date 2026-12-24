import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';

export type NameFormProps = {
  label: string;
  value: string;
  hint?: string;
  buttonTitle: string;
  maxLength: number;
  /** When false, saving an empty field clears the name. */
  isRequired: boolean;
  onSave: (name: string) => Promise<{ error: Error | null }>;
};

export function NameForm({
  label,
  value,
  hint,
  buttonTitle,
  maxLength,
  isRequired,
  onSave,
}: NameFormProps) {
  // Null until edited, so a name that loads or changes later still shows up.
  const [draft, setDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async () => {
    const name = (draft ?? value).trim();
    setErrorMessage(null);
    setIsSaved(false);
    if (isRequired && name.length === 0) {
      setErrorMessage('Please enter a name.');
      return;
    }
    setIsSaving(true);
    const { error } = await onSave(name);
    setIsSaving(false);
    if (error) {
      console.warn('Failed to save a name', error);
      setErrorMessage('Something went wrong saving that name. Please try again.');
      return;
    }
    setDraft(null);
    setIsSaved(true);
  };

  return (
    <View style={styles.form}>
      <TextField
        label={label}
        value={draft ?? value}
        onChangeText={(text) => {
          setDraft(text);
          setIsSaved(false);
        }}
        maxLength={maxLength}
        autoCapitalize="words"
      />
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
      {errorMessage || isSaved ? (
        <ThemedText
          type="small"
          themeColor={errorMessage ? 'statusCritical' : 'textSecondary'}
          accessibilityLiveRegion="polite"
        >
          {errorMessage ?? 'Name saved.'}
        </ThemedText>
      ) : null}
      <PrimaryButton
        title={buttonTitle}
        variant="secondary"
        onPress={handleSave}
        isLoading={isSaving}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 12,
  },
});
