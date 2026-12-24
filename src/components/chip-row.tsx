import { Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

import { selectedStateProps } from './selected-state-props';
import { ThemedText } from './themed-text';

export type ChipRowOption<T extends string | number> = { key: T; label: string };

export type ChipRowProps<T extends string | number> = {
  options: ChipRowOption<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
  /** One per line and full width, for a panel beside the content. */
  isStacked?: boolean;
};

export function ChipRow<T extends string | number>({
  options,
  activeKey,
  onSelect,
  isStacked = false,
}: ChipRowProps<T>) {
  const theme = useTheme();
  const { chipRadius } = useAppearanceStyle();

  return (
    <View style={isStacked ? styles.stack : styles.row}>
      {options.map((option) => {
        const isActive = option.key === activeKey;
        return (
          <Pressable
            key={option.key}
            onPress={() => onSelect(option.key)}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            {...selectedStateProps(isActive)}
            style={[
              styles.chip,
              isStacked && styles.chipStacked,
              {
                borderRadius: chipRadius,
                backgroundColor: isActive ? theme.tint : theme.surface,
                borderColor: isActive ? theme.tint : theme.borderStrong,
              },
            ]}
          >
            <ThemedText type="smallBold" themeColor={isActive ? 'tintText' : 'text'}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  stack: {
    gap: Spacing.two,
  },
  chip: {
    borderWidth: 1,
    minWidth: Spacing.touchTarget,
    minHeight: Spacing.touchTarget,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipStacked: {
    alignItems: 'flex-start',
  },
});
