import { StyleProp, StyleSheet, View, ViewProps, ViewStyle } from 'react-native';

import { IconName } from '@/components/icon';
import { CareCategory, IconBadge } from '@/components/icon-badge';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type CareCardProps = {
  /** Gives the card its category icon and color. Leave out for neutral cards. */
  category?: CareCategory;
  /** The icon for a card without a category. */
  icon?: IconName;
  title?: string;
  /** Tints the whole card. For the one thing on a screen that matters most. */
  emphasis?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onLayout?: ViewProps['onLayout'];
};

// The shared panel every section sits in, so that shape, edge and heading are
// decided in one place and follow the appearance style.
export function CareCard({
  category,
  icon,
  title,
  emphasis = false,
  children,
  style,
  onLayout,
}: CareCardProps) {
  const theme = useTheme();
  const { cardRadius, cardBorderWidth, cardShadow } = useAppearanceStyle();
  const isTinted = emphasis && category !== undefined;

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.card,
        {
          borderRadius: cardRadius,
          borderWidth: cardBorderWidth,
          borderColor: theme.border,
          boxShadow: cardShadow,
          backgroundColor: isTinted ? theme[`${category}AccentSoft`] : theme.surface,
        },
        style,
      ]}
    >
      {title ? (
        <View style={styles.header}>
          <IconBadge category={category} icon={icon} onTint={isTinted} />
          <ThemedText type="heading" headingLevel={2} style={styles.title}>
            {title}
          </ThemedText>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    flex: 1,
  },
});
