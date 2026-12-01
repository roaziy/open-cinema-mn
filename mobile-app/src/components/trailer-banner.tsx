import { WebView } from '@expo/dom-webview';
import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { API_BASE } from '@/lib/http';
import { youtubeId } from '@/lib/youtube';

/** How long the banner takes to cross between the still and the trailer. */
const CROSS_MS = 700;

/**
 * The film's trailer playing silently in the movie banner, over its key art. It loads the API's
 * player page (`/v1/trailer/:id`, which YouTube accepts as an embedder), stays invisible until
 * that page says the video has really been playing, crosses over, and at the end crosses back to
 * the still and stays there. Nothing at all for Reduce Motion, a non-YouTube link, a player
 * error, or while the screen is not in front.
 */
export function TrailerBanner({
  url,
  width,
  height,
}: {
  url: string | null;
  width: number;
  height: number;
}) {
  const focused = useIsFocused();
  const still = useReducedMotion();
  const [over, setOver] = useState(false);
  const shown = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const id = url ? youtubeId(url) : null;
  if (!id || still || !focused || over) return null;

  // The 16:9 player scaled to cover the banner and centred: its sides crop like the still's.
  const w = Math.max(width, Math.round((height * 16) / 9));
  const h = Math.max(height, Math.round((width * 9) / 16));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.clip, fade]} pointerEvents="none">
      <WebView
        source={{ uri: `${API_BASE}/trailer/${id}` }}
        containerStyle={{
          position: 'absolute',
          width: w,
          height: h,
          left: (width - w) / 2,
          top: (height - h) / 2,
        }}
        style={styles.web}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        allowsPictureInPictureMediaPlayback={false}
        allowsAirPlayForMediaPlayback={false}
        scrollEnabled={false}
        bounces={false}
        onMessage={(e) => {
          const said = e.nativeEvent.data;
          if (said === 'show') shown.set(withTiming(1, { duration: CROSS_MS }));
          else if (said === 'hide') {
            shown.set(withTiming(0, { duration: CROSS_MS }));
            setTimeout(() => setOver(true), CROSS_MS + 100);
          } else if (said === 'error') setOver(true);
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  web: { backgroundColor: 'transparent' },
});
