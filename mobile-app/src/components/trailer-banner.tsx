import { WebView } from '@expo/dom-webview';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { api } from '@/lib/api';
import { API_BASE } from '@/lib/http';
import { coverPicture, PictureBoxSchema, SCOPE } from '@/lib/trailer-crop';
import { youtubeId } from '@/lib/youtube';

/** How long the banner takes to cross between the still and the trailer. */
const CROSS_MS = 700;

/**
 * Runs in every frame of the page; acts only inside YouTube's player. Hides all of the player's
 * own drawing (controls, the start-up pause button and dimming, captions, title, logo, spinner)
 * so only the picture shows, keeps it silent, and tells the app "show" once the picture's clock
 * has moved (frames are on screen, not a black or half-loaded player) and "hide" just before
 * the end. A pause it did not ask for (WebKit stopping the picture) is played on, so it never
 * sits frozen. It posts only from events: the app's postMessage bridge is installed after it runs.
 * If WebKit ever stops letting it in, nothing says "show" and the still simply stays.
 */
const IN_PLAYER = `(function(){
if(!/(^|\\.)youtube(-nocookie)?\\.com$/.test(location.hostname))return;
var s=document.createElement('style');
s.textContent='body *{visibility:hidden!important}video{visibility:visible!important}';
document.documentElement.appendChild(s);
var post=function(m){window.ReactNativeWebView.postMessage(m)},shown=false,done=false;
var end=function(){if(!done){done=true;post('hide')}};
document.addEventListener('timeupdate',function(e){var v=e.target;if(v.tagName!=='VIDEO')return;
if(!v.muted)v.muted=true;
if(!shown&&!v.paused&&v.currentTime>0){shown=true;post('show')}
if(v.duration>0&&v.duration-v.currentTime<1.5)end()},true);
document.addEventListener('ended',end,true);
document.addEventListener('pause',function(e){var v=e.target;if(v.tagName==='VIDEO'&&!done&&!v.ended)setTimeout(function(){v.play().catch(function(){})},300)},true);
})();true;`;

/**
 * The film's trailer playing silently in the movie banner, over its key art. It loads the API's
 * player page (`/v1/trailer/:id`, which YouTube accepts as an embedder), stays invisible until
 * the picture is really moving, crosses over, and at the end crosses back to the still and stays
 * there. Nothing at all for Reduce Motion, a non-YouTube link, or while the screen is not in front.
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
  // iOS stops the page's video in the background and it stays frozen on return. So: back to the
  // still at once, and on return a fresh player (`round`), which crosses over again once it plays.
  const [round, setRound] = useState(0);
  useEffect(() => {
    let away = false;
    const sub = AppState.addEventListener('change', (now) => {
      if (now === 'background') {
        away = true;
        shown.set(0);
      } else if (now === 'active' && away) {
        away = false;
        setRound((r) => r + 1);
      }
    });
    return () => sub.remove();
  }, [shown]);
  // Leaving the screen drops the player; back in front a fresh one loads, so the banner must
  // start hidden again, or that player's black page shows until its video plays.
  useEffect(() => {
    if (!focused) shown.set(0);
  }, [focused, shown]);
  const id = url ? youtubeId(url) : null;
  const frame = useQuery({
    queryKey: ['trailer-frame', id],
    queryFn: async () => PictureBoxSchema.parse(await api(`/trailer/${id}/frame`, { auth: false })),
    enabled: !!id,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  if (!id || still || !focused || over) return null;

  // The player scaled so the trailer's picture covers the banner: it crops like the still.
  const player = coverPicture(frame.data ?? SCOPE, width, height);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.clip, fade]} pointerEvents="none">
      <WebView
        key={round}
        source={{ uri: `${API_BASE}/trailer/${id}` }}
        injectedJavaScriptBeforeContentLoaded={IN_PLAYER}
        containerStyle={{ position: 'absolute', ...player }}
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
          }
        }}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  web: { backgroundColor: 'transparent' },
});
