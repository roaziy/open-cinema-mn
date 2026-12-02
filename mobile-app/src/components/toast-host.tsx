import { CircleAlert, Info } from 'lucide-react-native';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  type EntryExitAnimationFunction,
  FadeIn,
  FadeOut,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useToast } from '@/lib/toast';
import { colors, space } from '@/theme/tokens';
import { fonts } from '@/theme/type';

const ios = Platform.OS === 'ios';
/** How far above its resting place the capsule starts and leaves to: off the top of the screen. */
const OFF = 140;
const drop: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { transform: [{ translateY: -OFF }] },
    animations: {
      transform: [{ translateY: withSpring(0, { damping: 26, stiffness: 300, mass: 0.7 }) }],
    },
  };
};
const lift: EntryExitAnimationFunction = () => {
  'worklet';
  return {
    initialValues: { transform: [{ translateY: 0 }] },
    animations: { transform: [{ translateY: withTiming(-OFF, { duration: 200 }) }] },
  };
};

/**
 * The one toast layer, mounted at the root. A capsule drops in on a spring at the header's line,
 * over a dark wash that fades down from the top edge, so it reads on any art or title it lands on.
 * On iOS it sits in a full-window overlay, which is painted above native sheets and modals (gate,
 * login). The overlay stays mounted for the app's lifetime: it moves VoiceOver focus to itself
 * every time it attaches, so mounting it per toast would pull focus off the seat just tapped. It
 * is not modal, touches pass through it, and the toast inside is hidden from VoiceOver (showToast
 * announces it instead). Elsewhere a plain absolute layer with a live region is enough.
 */
export function ToastHost() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const top = insets.top + 6;
  const error = toast?.tone === 'error';
  const Icon = error ? CircleAlert : Info;
  const layer = (
    <View pointerEvents="none" accessibilityElementsHidden={ios} style={styles.layer}>
      {toast ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(200)}
          style={[styles.wash, { height: top + 130 }]}
        >
          <Svg style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="toast-wash" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000" stopOpacity={0.72} />
                <Stop offset="0.55" stopColor="#000" stopOpacity={0.42} />
                <Stop offset="1" stopColor="#000" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#toast-wash)" />
          </Svg>
        </Animated.View>
      ) : null}
      <View style={[styles.lane, { paddingTop: top }]}>
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={drop}
            exiting={lift}
            style={styles.toast}
            accessibilityLiveRegion="polite"
          >
            <Icon size={19} strokeWidth={2.4} color={error ? colors.danger : colors.action} />
            <Text style={styles.text} numberOfLines={2}>
              {toast.message}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
  if (!ios) return layer;
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
      {layer}
    </FullWindowOverlay>
  );
}

const styles = StyleSheet.create({
  layer: StyleSheet.absoluteFill,
  wash: { position: 'absolute', top: 0, left: 0, right: 0 },
  lane: { paddingHorizontal: space.xl, alignItems: 'center' },
  toast: {
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.raised,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    paddingVertical: 12,
    paddingLeft: 20,
    paddingRight: 24,
    boxShadow: '0 2px 4px rgba(10,10,11,0.06), 0 12px 32px rgba(10,10,11,0.14)',
  },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 18,
    color: colors.ink,
    flexShrink: 1,
  },
});
