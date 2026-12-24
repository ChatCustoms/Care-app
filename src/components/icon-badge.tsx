import { StyleSheet, View } from 'react-native';

import { Icon, IconName } from '@/components/icon';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type CareCategory = 'feed' | 'diaper' | 'medication' | 'note' | 'appointment';

export type IconBadgeProps = {
  /** Sets both the icon and its color. */
  category?: CareCategory;
  /** For anything that isn't a care category, drawn in neutral colors. */
  icon?: IconName;
  /** Set when the badge sits on a panel already tinted in its category color. */
  onTint?: boolean;
};

// The colored square that says what kind of care something is. Always shown
// next to the words, so it is hidden from screen readers.
export function IconBadge({ category, icon, onTint }: IconBadgeProps) {
  const theme = useTheme();
  const { badgeRadius } = useAppearanceStyle();
  const name = icon ?? category;
  if (!name) return null;

  const color = category ? theme[`${category}Accent`] : theme.textSecondary;
  const tinted = category ? theme[`${category}AccentSoft`] : theme.backgroundElement;

  return (
    <View
      style={[
        styles.badge,
        { borderRadius: badgeRadius, backgroundColor: onTint ? theme.surface : tinted },
      ]}
      aria-hidden
    >
      <Icon name={name} size={20} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
