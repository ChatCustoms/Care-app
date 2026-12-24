import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type EmptyStateProps = {
  title: string;
  description?: string;
  /** One thing to do about it, if there is one. */
  children?: React.ReactNode;
};

// A dashed outline means "nothing on record" here, as it does on StatusPill.
export function EmptyState({ title, description, children }: EmptyStateProps) {
  const theme = useTheme();
  const { controlRadius } = useAppearanceStyle();

  return (
    <View
      style={[styles.container, { borderColor: theme.borderStrong, borderRadius: controlRadius }]}
    >
      <ThemedText type="default" style={styles.title}>
        {title}
      </ThemedText>
      {description ? (
        <ThemedText type="small" themeColor="textSecondary">
          {description}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderStyle: 'dashed',
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    gap: Spacing.one,
  },
  title: {
    fontWeight: 600,
  },
});
