import { StyleSheet, View } from 'react-native';
import Animated, { interpolate, type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';
import { Fade } from './fade';

/**
 * A canvas scrim under the status bar that fades in once content scrolls up to it, so poster art
 * and captions never run under the clock. `from` is the scroll offset where it starts showing.
 */
export function ScreenEdge({
  scrollY,
  from,
  top,
}: {
  scrollY: SharedValue<number>;
  from: number;
  top: number;
}) {
  const anim = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [from, from + 40], [0, 1], 'clamp'),
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.edge, { height: top + 16 }, anim]}>
      <View style={StyleSheet.absoluteFill}>
        <Fade color={colors.canvas} to="top" strength={0.95} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, left: 0, right: 0 },
});
