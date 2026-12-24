import { Platform, StyleSheet, Switch, type SwitchProps, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ToggleRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
};

export function ToggleRow({ label, value, onValueChange }: ToggleRowProps) {
  const theme = useTheme();
  // react-native-web has its own prop for the thumb while on, teal by default.
  const webProps =
    Platform.OS === 'web' ? ({ activeThumbColor: theme.tintText } as SwitchProps) : null;

  return (
    <View style={styles.row}>
      <ThemedText type="default" style={styles.label}>
        {label}
      </ThemedText>
      <Switch
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={label}
        trackColor={{ false: theme.backgroundSelected, true: theme.tint }}
        thumbColor={value ? theme.tintText : theme.borderStrong}
        style={styles.switch}
        {...webProps}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    minHeight: Spacing.touchTarget,
  },
  label: {
    flex: 1,
  },
  // The browser version is only 20px tall unless told otherwise.
  switch: Platform.select({ web: { width: 52, height: 28 }, default: {} }),
});
