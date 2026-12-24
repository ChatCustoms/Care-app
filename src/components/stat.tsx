import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/** A figure with its label underneath, for totals that get compared at a glance. */
export function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <ThemedText type="figure">{value}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 56,
  },
});
