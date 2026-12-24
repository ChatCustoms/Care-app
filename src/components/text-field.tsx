import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

export type TextFieldProps = TextInputProps & {
  label: string;
  error?: string;
};

export function TextField({ label, error, style, ...rest }: TextFieldProps) {
  const theme = useTheme();
  const { controlRadius } = useAppearanceStyle();

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: theme.background,
            borderColor: theme.borderStrong,
            borderRadius: controlRadius,
            color: theme.text,
          },
          rest.multiline && styles.multiline,
          style,
        ]}
        placeholderTextColor={theme.textSecondary}
        autoCorrect={false}
        accessibilityLabel={label}
        {...rest}
      />
      {error ? (
        <ThemedText type="small" themeColor="statusCritical">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  input: {
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 16,
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
