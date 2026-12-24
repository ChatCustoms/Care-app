import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'display'
    | 'figure'
    | 'heading'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
  /** Marks the text as a heading: 1 for the screen, 2 for a card, 3 within one. */
  headingLevel?: 1 | 2 | 3;
};

// Headings take on the appearance style's typeface. Body text never does.
const HEADING_TYPES = new Set<ThemedTextProps['type']>(['title', 'subtitle', 'heading']);
// Figures take its weight only: some serifs draw digits at uneven heights,
// which is harder to read at a glance.
const FIGURE_TYPES = new Set<ThemedTextProps['type']>(['display', 'figure']);

// Browsers announce every heading as level 1 unless told otherwise. Native
// platforms only know "heading".
function headingProps(level: number): TextProps {
  return Platform.OS === 'web'
    ? ({ accessibilityRole: 'header', 'aria-level': level } as TextProps)
    : { accessibilityRole: 'header' };
}

export function ThemedText({
  style,
  type = 'default',
  themeColor,
  headingLevel,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme();
  const { heading } = useAppearanceStyle();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'display' && styles.display,
        type === 'heading' && styles.heading,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        type === 'linkPrimary' && [styles.linkPrimary, { color: theme.tint }],
        type === 'code' && styles.code,
        type === 'figure' && styles.figure,
        HEADING_TYPES.has(type) && heading,
        FIGURE_TYPES.has(type) && { fontWeight: heading.fontWeight },
        style,
      ]}
      {...(headingLevel ? headingProps(headingLevel) : null)}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 34,
    lineHeight: 40,
  },
  subtitle: {
    fontSize: 28,
    lineHeight: 34,
  },
  // The one figure on a screen that has to be readable across a room.
  display: {
    fontSize: 44,
    lineHeight: 50,
    fontVariant: ['tabular-nums'],
  },
  figure: {
    fontSize: 28,
    lineHeight: 34,
    fontVariant: ['tabular-nums'],
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
