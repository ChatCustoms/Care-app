import { StyleSheet, View } from 'react-native';

import { TextButton } from '@/components/text-button';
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
      <TextButton title="Try again" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.half,
    alignItems: 'flex-start',
  },
});
