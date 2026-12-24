import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';

import { DocumentTitle } from '@/components/document-title';
import { LoadFailed } from '@/components/load-failed';
import { SessionProvider, useSession } from '@/features/auth/session-provider';
import { HouseholdProvider, useHousehold } from '@/features/households/household-provider';
import { PhotoUrlsProvider } from '@/features/profilePhotos/photo-urls-provider';
import { ThemeProvider, useThemeContext } from '@/features/theme/theme-provider';
import { useSyncDocumentTheme } from '@/features/theme/use-sync-document-theme';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { session, isLoading: isSessionLoading } = useSession();
  const {
    household,
    careRecipient,
    isLoading: isHouseholdLoading,
    loadFailed,
    retryLoad,
  } = useHousehold();
  const { resolvedScheme, theme, isLoading: isThemeLoading } = useThemeContext();
  useSyncDocumentTheme(theme.background, resolvedScheme);

  const isLoading = isSessionLoading || (!!session && isHouseholdLoading) || isThemeLoading;
  const isOnboarded = !!household && !!careRecipient;

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;
  if (session && loadFailed) return <LoadFailed onRetry={retryLoad} />;

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="reset-password" />
        <Stack.Protected guard={!!session && isOnboarded}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !isOnboarded}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
    </>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <DocumentTitle />
      <SessionProvider>
        <HouseholdProvider>
          <PhotoUrlsProvider>
            <RootNavigator />
          </PhotoUrlsProvider>
        </HouseholdProvider>
      </SessionProvider>
    </ThemeProvider>
  );
}
