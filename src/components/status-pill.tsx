import { StyleSheet, View, ViewStyle } from 'react-native';

import { Icon, IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemeTokens } from '@/constants/theme';
import { useAppearanceStyle, useTheme } from '@/hooks/use-theme';

export type StatusPillKind =
  'recorded' | 'skipped' | 'upcoming' | 'soon' | 'due' | 'overdue' | 'notRecorded';

type Look = { icon: IconName; color: string; text: string; container: ViewStyle };

// Each kind differs in icon, outline and wording as well as color:
//   filled softly   = it was recorded
//   thin outline    = still to come
//   solid           = needs someone now
//   dashed outline  = there is no record either way
function getLook(kind: StatusPillKind, theme: ThemeTokens): Look {
  const soft = { backgroundColor: theme.backgroundSelected, borderColor: theme.backgroundSelected };
  const solid = (color: string) => ({
    color: theme.statusFillText,
    text: theme.statusFillText,
    container: { backgroundColor: color, borderColor: color },
  });

  switch (kind) {
    case 'recorded':
      return { icon: 'check', color: theme.statusSuccess, text: theme.text, container: soft };
    case 'skipped':
      return { icon: 'skip', color: theme.textSecondary, text: theme.text, container: soft };
    case 'upcoming':
      return {
        icon: 'timeline',
        color: theme.textSecondary,
        text: theme.text,
        container: { borderColor: theme.borderStrong },
      };
    case 'soon':
      return {
        icon: 'timeline',
        color: theme.statusWarning,
        text: theme.text,
        container: { backgroundColor: theme.surface, borderColor: theme.statusWarning },
      };
    case 'due':
      return { icon: 'warning', ...solid(theme.statusUrgent) };
    case 'overdue':
      return { icon: 'warning', ...solid(theme.statusCritical) };
    case 'notRecorded':
      return {
        icon: 'question',
        color: theme.textSecondary,
        text: theme.text,
        container: { borderColor: theme.borderStrong, borderStyle: 'dashed' },
      };
  }
}

export function StatusPill({ kind, label }: { kind: StatusPillKind; label: string }) {
  const theme = useTheme();
  const { chipRadius } = useAppearanceStyle();
  const look = getLook(kind, theme);

  return (
    <View style={[styles.pill, { borderRadius: chipRadius }, look.container]}>
      <Icon name={look.icon} size={16} color={look.color} />
      <ThemedText type="smallBold" style={[styles.label, { color: look.text }]}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    borderWidth: 1,
    paddingVertical: 3,
    paddingLeft: 7,
    paddingRight: 10,
  },
  label: {
    flexShrink: 1,
  },
});
