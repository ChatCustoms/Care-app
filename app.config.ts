import { ConfigContext, ExpoConfig } from 'expo/config';
import { ConfigPlugin, withEntitlementsPlist } from 'expo/config-plugins';

// expo-notifications unconditionally adds the 'aps-environment' (Push
// Notifications) entitlement, purely because the module supports remote
// push — even though this app only ever schedules local notifications (see
// KNOWN_LIMITATIONS.md: "no push infrastructure in MVP"). Free Apple
// Developer "Personal Team" accounts cannot provision that capability at
// all, which blocks every build. Removing it has no effect on local
// notification scheduling, which doesn't use APNs. Must run after
// 'expo-notifications' in the plugins array below.
const withoutPushEntitlement: ConfigPlugin = (config) =>
  withEntitlementsPlist(config, (config) => {
    delete config.modResults['aps-environment'];
    return config;
  });

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'MaddieLog',
  slug: 'care-app',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/maddielog-icon.png',
  scheme: 'careapp',
  userInterfaceStyle: 'automatic',
  ios: {
    icon: './assets/images/maddielog-icon.png',
    bundleIdentifier: 'com.stephanochatham.careapp',
    // Personal Team (free Apple ID, no paid Developer Program) — needed for
    // the widget's App Group entitlement to provision on a real device.
    appleTeamId: 'THALR8ZTA3',
    // supportsTablet: false — this is a phone-first caregiving app.
    supportsTablet: false,
    // App Group for the widget extension (Milestone 12) to share
    // pre-computed feed/medication status with the main app — the widget
    // never calls Supabase directly. Referenced (not duplicated) by
    // targets/widget/expo-target.config.js so the two can't drift apart.
    entitlements: {
      'com.apple.security.application-groups': ['group.com.stephanochatham.careapp'],
    },
  },
  android: {
    package: 'com.stephanochatham.careapp',
    adaptiveIcon: {
      backgroundColor: '#F7F4EB',
      // Smaller than the main icon: Android crops this one to a circle.
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    // Mods that touch the same file (entitlements, here) run in *reverse*
    // plugins-array order — last registered runs first. This has to be
    // listed before 'expo-notifications' so it actually executes after it.
    // @expo/config-plugins accepts a plugin function directly at runtime;
    // ExpoConfig['plugins'] just doesn't type that case.
    withoutPushEntitlement as unknown as string,
    'expo-notifications',
    '@bacons/apple-targets',
    [
      'expo-image-picker',
      {
        photosPermission: 'MaddieLog uses the photo you choose as your profile photo.',
        // Photos come from the library only.
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    './modules/expo-widget-module/app.plugin.js',
    [
      'expo-splash-screen',
      {
        // The default palette's background, so the app opens without a flash.
        backgroundColor: '#FBFAF6',
        image: './assets/images/splash-icon.png',
        imageWidth: 160,
        dark: {
          backgroundColor: '#1B1D18',
          image: './assets/images/splash-icon-dark.png',
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  // EXPO_PUBLIC_* variables are available at runtime via process.env.
  // They are NOT secrets — do not put private keys here.
  extra: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  },
});
