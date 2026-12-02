import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useI18n } from '@/i18n';
import { useMovies } from '@/lib/catalog';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/type';

/** The native splash's colour and mark size (app.config.ts, expo-splash-screen): keep them twins. */
export const SPLASH_COLOR = colors.action;
export const SPLASH_MARK = 96;

/** Never gone sooner than this, so a fast start does not flash. */
const MIN_VISIBLE_MS = 800;
/** Past these marks a bare logo could look frozen: say what is happening. */
const HINTS = [
  { after: 5000, key: 'splash.loading' },
  { after: 10000, key: 'splash.server' },
] as const;

/**
 * App-open screen: flat brand blue and the white mark, the native splash's twin, held over the
 * app until it has started and the films for home are in (or failed), then faded away. The system
 * hands over to it mid-launch, so the two read as one screen.
 */
export function BrandSplash({ booted }: { booted: boolean }) {
  const { t } = useI18n();
  // The same query as home: the splash waits for it, home then draws with the films at once.
  const films = useMovies('now');
  const ready = booted && !films.isPending;
  const [minElapsed, setMinElapsed] = useState(false);
  const [hint, setHint] = useState<(typeof HINTS)[number]['key'] | null>(null);

  useEffect(() => {
    const timers = [
      setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS),
      ...HINTS.map((h) => setTimeout(() => setHint(h.key), h.after)),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  if (ready && minElapsed) return null;

  return (
    <Animated.View
      exiting={FadeOut.duration(320)}
      // Swallows touches: nothing behind it is ready yet. Above every other overlay.
      style={[StyleSheet.absoluteFill, styles.root]}
    >
      <Image
        source={require('../../assets/images/splash-mark.png')}
        style={styles.mark}
        contentFit="contain"
      />
      {hint ? (
        <Animated.View entering={FadeIn.duration(400)} style={styles.hint}>
          <ActivityIndicator color="#FFFFFF" />
          <Text style={styles.hintText}>{t(hint)}</Text>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    zIndex: 200,
    backgroundColor: SPLASH_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: { width: SPLASH_MARK, height: SPLASH_MARK },
  hint: {
    position: 'absolute',
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hintText: { fontFamily: fonts.medium, fontSize: 14, color: 'rgba(255,255,255,0.9)' },
});
