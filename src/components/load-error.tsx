import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type LoadErrorProps = {
  /** True when earlier data is still on screen, so it may be out of date. */
  hasOlderData: boolean;
  onRetry: () => void;
};

// Without this, a failed fetch looks the same as "nothing was recorded".
export function LoadError({ hasOlderData, onRetry }: LoadErrorProps) {
  return (
    <View style={styles.container}>
      <ThemedText type="small" themeColor="statusCritical" accessibilityLiveRegion="polite">
        {hasOlderData
          ? "Couldn't refresh. What's shown may be out of date."
          : "Couldn't load care records. Please check your connection."}
      </ThemedText>
      <Pressable onPress={onRetry} accessibilityRole="button" style={styles.retry}>
        <ThemedText type="linkPrimary">Try again</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.half,
    alignItems: 'flex-start',
  },
  retry: {
    minHeight: Spacing.touchTarget,
    justifyContent: 'center',
  },
});
