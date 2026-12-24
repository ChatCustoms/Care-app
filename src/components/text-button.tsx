import { Href, Link } from 'expo-router';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type TextButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  destructive?: boolean;
};

/** A quiet action such as Edit or Cancel, with a full-size tap target. */
export function TextButton({ title, destructive, ...rest }: TextButtonProps) {
  return (
    <Pressable accessibilityRole="button" style={styles.target} {...rest}>
      <ThemedText type="smallBold" themeColor={destructive ? 'statusCritical' : 'tint'}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

/** The same thing for going somewhere rather than doing something. */
export function TextLink({ title, href }: { title: string; href: Href }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" style={styles.target}>
        <ThemedText type="smallBold" themeColor="tint">
          {title}
        </ThemedText>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  target: {
    alignSelf: 'flex-start',
    minWidth: Spacing.touchTarget,
    minHeight: Spacing.touchTarget,
    justifyContent: 'center',
  },
});
