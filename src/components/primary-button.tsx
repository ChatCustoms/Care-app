import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';

export type PrimaryButtonProps = Omit<PressableProps, 'children'> & {
  title: string;
  isLoading?: boolean;
  /** 'secondary' is outlined, for anything that isn't the main action nearby. */
  variant?: 'primary' | 'secondary';
};

export function PrimaryButton({
  title,
  isLoading,
  variant = 'primary',
  disabled,
  style,
  ...rest
}: PrimaryButtonProps) {
  const theme = useTheme();
  const { controlRadius } = useAppearanceStyle();
  const isPrimary = variant === 'primary';
  const contentColor = isPrimary ? theme.tintText : theme.text;
  const isDisabled = disabled || isLoading;

  return (
    <Pressable
      style={(state) => [
        styles.button,
        {
          borderRadius: controlRadius,
          backgroundColor: isPrimary ? theme.tint : theme.surface,
          borderColor: isPrimary ? theme.tint : theme.borderStrong,
        },
        state.pressed && styles.pressed,
        isDisabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
      ]}
      disabled={isDisabled}
      accessibilityRole="button"
      {...rest}
    >
      {isLoading ? (
        <ActivityIndicator color={contentColor} />
      ) : (
        <ThemedText type="smallBold" style={[styles.title, { color: contentColor }]}>
          {title}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
});
