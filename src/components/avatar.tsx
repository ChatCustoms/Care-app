import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export type AvatarProps = {
  uri?: string | null;
  name: string;
  size?: number;
  onError?: () => void;
  /** Hides it from screen readers, for when the name is right beside it. */
  isDecorative?: boolean;
};

function getInitials(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return '?';
  const parts = trimmed.split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

// Initials on a tinted circle, with the photo drawn over them. They show until
// it has loaded, and again if it can't.
export function Avatar({ uri, name, size = 48, onError, isDecorative = false }: AvatarProps) {
  const theme = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const hasPhoto = Boolean(uri) && uri !== failedUri;

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.tint },
      ]}
      {...(isDecorative
        ? { 'aria-hidden': true }
        : {
            accessible: true,
            accessibilityLabel: hasPhoto ? `${name}'s photo` : `${name}'s avatar`,
          })}
    >
      <ThemedText type="smallBold" style={{ fontSize: size * 0.38, color: theme.tintText }}>
        {getInitials(name)}
      </ThemedText>
      {uri && hasPhoto ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          // Photos are private: keep no copy in the phone's storage.
          cachePolicy="memory"
          onError={() => {
            setFailedUri(uri);
            onError?.();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
