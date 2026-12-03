/// <reference types="node" />
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GILROY = ['Regular', 'Medium', 'SemiBold'].map((w) => `./assets/fonts/private/GIP-${w}.otf`);
const ONEST = ['Regular', 'Medium', 'SemiBold'].map((w) => `./assets/fonts/Onest-${w}.ttf`);

// Gilroy is commercial and never committed: it is embedded only when the gitignored
// files exist locally. Otherwise the bundled Onest (OFL) is used.
const hasGilroy = GILROY.every((f) => existsSync(resolve(__dirname, f)));
const fonts = hasGilroy ? GILROY : ONEST;

const CANVAS = '#0B0B0D';
const APP_NAME = process.env.APP_NAME ?? 'Open Cinema';
const CALENDAR_REASON = `Үзвэрийн цагийг календарьт нэмэхийн тулд хандах эрх хэрэгтэй. / ${APP_NAME} adds your showtime to your calendar.`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP_NAME,
  slug: 'open-cinema',
  scheme: 'opencinema',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'dark',
  backgroundColor: CANVAS,
  platforms: ['ios', 'android'],
  ios: {
    // Icon Composer document (layered Liquid Glass icon); `icon` above stays the flat fallback.
    icon: './assets/app.icon',
    // Signing team for local device builds, kept out of the repo; every prebuild then keeps it
    // instead of the team picked by hand in Xcode.
    appleTeamId: process.env.APPLE_TEAM_ID,
    bundleIdentifier: process.env.APP_BUNDLE_ID ?? 'cloud.roaziy.opencinema',
    supportsTablet: false,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: process.env.APP_BUNDLE_ID ?? 'cloud.roaziy.opencinema',
    adaptiveIcon: {
      backgroundColor: '#2B7FFF',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    // Apple's map view (expo-maps) needs iOS 17.
    ['expo-build-properties', { ios: { deploymentTarget: '17.0' } }],
    'expo-asset',
    [
      'expo-splash-screen',
      // Flat brand blue and the white mark: the in-app BrandSplash is its twin (same colour, size).
      { backgroundColor: '#2B7FFF', image: './assets/images/splash-mark.png', imageWidth: 96 },
    ],
    ['expo-font', { fonts }],
    'expo-secure-store',
    [
      'expo-calendar',
      {
        // Adding a ticket only needs write-only access (iOS 17+): the app never reads the calendar.
        writeOnlyAccess: true,
        // The app never touches reminders.
        remindersPermission: false,
        writeOnlyCalendarPermission: CALENDAR_REASON,
        calendarPermission: CALENDAR_REASON,
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    gilroy: hasGilroy,
  },
});
