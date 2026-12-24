import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { RAIL_WIDTH, SIDEBAR_WIDTH, Spacing } from '@/constants/theme';
import { useReconcileNotifications } from '@/features/notifications/use-reconcile-notifications';
import { useSyncWidgetStorage } from '@/features/notifications/use-sync-widget-storage';
import { useLayout } from '@/hooks/use-layout';
import { useTheme } from '@/hooks/use-theme';

const TAB_ICON: Record<string, IconName> = {
  today: 'today',
  timeline: 'timeline',
  summary: 'summary',
  appointments: 'appointment',
  settings: 'settings',
};

// route.name isn't always the bare screen name: a leaf `index.tsx` with no
// sibling `_layout.tsx` (today, timeline, summary, appointments) is named
// e.g. "today/index", while a screen that owns its own nested layout
// (settings, which has settings/_layout.tsx for its medications sub-screen)
// keeps the bare directory name "settings". Strip the trailing segment so
// every route resolves the same way.
function tabIconName(routeName: string): IconName {
  const key = routeName.replace(/\/index$/, '');
  return TAB_ICON[key];
}

const SIDEBAR_BRAND_HEIGHT = 80;

// Using stable Tabs (not the unstable NativeTabs experiment from the template).
export default function AppLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { navigation } = useLayout();
  const isSide = navigation !== 'bar';
  const isSidebar = navigation === 'sidebar';
  // The default bar height clips label descenders in browsers. Native keeps
  // its own platform height.
  const webTabBarHeight = Platform.OS === 'web' ? { height: 56 + insets.bottom } : null;

  // The single app-wide owner of notification reconciliation — see the hook
  // for why this can't live in a per-tab screen (Tabs unmount inactive
  // screens; this layout is the only component mounted across tab switches).
  useReconcileNotifications();
  // A sibling, not part of the hook above — see its own comment for why
  // widget-storage sync is kept separate from notification reconciliation.
  useSyncWidgetStorage();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarPosition: isSide ? 'left' : 'bottom',
        tabBarVariant: isSide ? 'material' : 'uikit',
        // On a phone or upright tablet the bar picks for itself.
        tabBarLabelPosition: isSidebar ? 'beside-icon' : isSide ? 'below-icon' : undefined,
        // Down the side the current section is a filled shape as well as a
        // color. The tint isn't readable on that fill in every palette.
        tabBarActiveTintColor: isSide ? theme.text : theme.tint,
        tabBarActiveBackgroundColor: isSide ? theme.backgroundSelected : undefined,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: isSide
          ? {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              width: isSidebar ? SIDEBAR_WIDTH : RAIL_WIDTH,
              minWidth: 0,
              paddingTop: insets.top + (isSidebar ? SIDEBAR_BRAND_HEIGHT : Spacing.three),
              paddingStart: insets.left + (isSidebar ? 12 : Spacing.one),
              paddingEnd: isSidebar ? 12 : Spacing.one,
            }
          : {
              backgroundColor: theme.surface,
              borderTopColor: theme.border,
              ...webTabBarHeight,
            },
        tabBarBackground: isSidebar
          ? () => (
              <View style={[styles.brand, { top: insets.top }]}>
                <ThemedText type="heading">MaddieLog</ThemedText>
              </View>
            )
          : undefined,
        // The default clips its contents, which hides the keyboard focus ring.
        tabBarItemStyle: isSide ? styles.sideItem : undefined,
        tabBarLabelStyle: isSidebar
          ? styles.sidebarLabel
          : isSide
            ? styles.railLabel
            : // Just enough for "Appointments" to fit a 375px-wide phone browser.
              Platform.select({ web: { letterSpacing: -0.4 } }),
        tabBarIcon: ({ color, size }) => (
          <Icon name={tabIconName(route.name)} color={color} size={size} />
        ),
      })}
    >
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
      <Tabs.Screen name="summary" options={{ title: 'Summary' }} />
      <Tabs.Screen name="appointments" options={{ title: 'Appointments' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  brand: {
    position: 'absolute',
    left: 28,
    height: SIDEBAR_BRAND_HEIGHT,
    justifyContent: 'center',
  },
  sideItem: {
    overflow: 'visible',
  },
  sidebarLabel: {
    fontSize: 15,
  },
  railLabel: {
    fontSize: 12,
    marginTop: Spacing.one,
  },
});
