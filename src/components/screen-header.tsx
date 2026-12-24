import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppearanceStyle } from '@/constants/appearance-style';
import { Spacing } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type ScreenHeaderProps = {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  right?: React.ReactNode;
};

export function ScreenHeader({ title, eyebrow, subtitle, right }: ScreenHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        {eyebrow ? (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {eyebrow}
          </ThemedText>
        ) : null}
        <ThemedText type="title" headingLevel={1}>
          {title}
        </ThemedText>
        <TitleMark />
        {subtitle ? (
          <ThemedText type="default" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const MARK_SHAPES: Record<
  AppearanceStyle['titleMark'],
  { width: number; height: number; borderRadius: number }[]
> = {
  bar: [{ width: 36, height: 4, borderRadius: 2 }],
  block: [
    { width: 28, height: 6, borderRadius: 0 },
    { width: 6, height: 6, borderRadius: 0 },
  ],
  dots: [
    { width: 6, height: 6, borderRadius: 3 },
    { width: 6, height: 6, borderRadius: 3 },
    { width: 6, height: 6, borderRadius: 3 },
  ],
};

/** The appearance style's small signature. Purely decorative. */
export function TitleMark() {
  const theme = useTheme();
  const { titleMark } = useAppearanceStyle();

  return (
    <View style={styles.mark} aria-hidden>
      {MARK_SHAPES[titleMark].map((shape, index) => (
        <View key={index} style={[shape, { backgroundColor: theme.highlight }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  text: {
    // Lets a long title wrap instead of pushing `right` off-screen.
    flex: 1,
    gap: Spacing.one,
  },
  mark: {
    // One height for every shape, so switching style never moves the page.
    height: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
});
