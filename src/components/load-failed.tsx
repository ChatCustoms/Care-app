import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, WebFormColumn } from '@/constants/theme';

export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedText type="subtitle" headingLevel={1}>
          We couldn&apos;t load your household
        </ThemedText>
        <ThemedText type="default" themeColor="textSecondary">
          Your care records are safe. Please check your connection and try again.
        </ThemedText>
        <PrimaryButton title="Try Again" onPress={onRetry} />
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
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
});
