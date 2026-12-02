import { Link, router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable as RNPressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { type SharedValue, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { haptic } from '@/lib/haptics';
import type { MovieSummary } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Fade } from './fade';
import { KeyArt } from './key-art';
import { blurbOf, MovieMeta, MovieTitle } from './movie-headline';
import { Pressable } from './pressable';

/** Room under the button for the page dots. */
const DOTS_ROOM = 38;
/**
 * The hero's art: taller than the movie page's (683pt on a 402pt phone), most of the screen with
 * the next row's heading still peeking under it; capped for tablets.
 */
const heroArtHeight = (width: number): number => Math.min(Math.round(width * 1.7), 760);
/** The hero's height: its art, then the dots. */
export const heroHeight = (width: number): number => heroArtHeight(width) + DOTS_ROOM;
/** How far a pull-down may stretch a page's backdrop upward before it is clipped. */
const STRETCH_ROOM = 1000;
/** How long a film stays up before the pager moves on by itself. */
const AUTO_MS = 5000;
// ponytail: "endless" = the films repeated LAPS times, starting in the middle; a person would
// have to swipe ~LAPS/2 laps one way to reach an end. Swap for clone-and-jump if that ever matters.
const LAPS = 200;

/** Horizontal pager of now-showing films: each page is the film's poster, full width. */
export function HeroPager(props: { movies: MovieSummary[]; scrollY?: SharedValue<number> }) {
  // A new film count starts the pager over, in the middle of its laps.
  return <Pager key={props.movies.length} {...props} />;
}

function Pager({
  movies,
  scrollY,
}: {
  movies: MovieSummary[];
  /** The page's vertical scroll offset: pulling past the top stretches the backdrops. */
  scrollY?: SharedValue<number>;
}) {
  const { width } = useWindowDimensions();
  const n = movies.length;
  const loop = n > 1;
  const pages = useMemo(
    () => (loop ? Array.from({ length: n * LAPS }, (_, i) => movies[i % n]) : movies),
    [movies, n, loop],
  );
  const start = loop ? n * (LAPS / 2) : 0;
  const list = useRef<FlatList<MovieSummary>>(null);
  const pos = useRef(start);
  const [index, setIndex] = useState(0);

  // Move on every AUTO_MS while the home tab is on screen; a touch holds it, Reduce Motion stops it.
  const focused = useIsFocused();
  const still = useReducedMotion();
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const arm = useCallback(() => {
    clearInterval(timer.current);
    if (!loop || !focused || still) return;
    timer.current = setInterval(() => {
      pos.current += 1;
      setIndex(pos.current % n);
      list.current?.scrollToOffset({ offset: pos.current * width, animated: true });
    }, AUTO_MS);
  }, [loop, focused, still, n, width]);
  useEffect(() => {
    arm();
    return () => clearInterval(timer.current);
  }, [arm]);

  const hold = useCallback(() => clearInterval(timer.current), []);
  const onEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / width);
      if (next !== pos.current) haptic.select();
      pos.current = next;
      setIndex(next % n);
      arm();
    },
    [width, n, arm],
  );

  return (
    <View style={{ height: heroHeight(width) }}>
      <FlatList
        ref={list}
        data={pages}
        keyExtractor={(m, i) => `${m.id}-${i}`}
        horizontal
        pagingEnabled
        initialScrollIndex={start}
        // A single film has nowhere to go: no swipe, no bounce into bare canvas.
        bounces={false}
        overScrollMode="never"
        scrollEnabled={loop}
        // The backdrops stretch above the pager when the page is pulled down: do not clip them.
        style={{ overflow: 'visible' }}
        showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={hold}
        onScrollEndDrag={arm}
        onMomentumScrollEnd={onEnd}
        windowSize={3}
        initialNumToRender={1}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => <Page movie={item} width={width} scrollY={scrollY} />}
      />
      <View style={styles.dots} pointerEvents="none">
        {movies.map((m, i) => (
          <View key={m.id} style={[styles.pip, i === index && styles.pipOn]} />
        ))}
      </View>
    </View>
  );
}

function Page({
  movie,
  width,
  scrollY,
}: {
  movie: MovieSummary;
  width: number;
  scrollY?: SharedValue<number>;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const book = () => router.push(`/movie/${movie.id}/showtimes`);
  // The movie page's header, page by page: the film's clean key art (no printed title) filling the
  // hero, its logo, facts and blurb on the art's foot, then the button.
  const artH = heroArtHeight(width);
  const blurb = blurbOf(movie);
  return (
    // The whole page is one Link (its button keeps its own press), so the art itself is the zoom's
    // source: UIKit lifts it and hides it while it flies into the movie page (iOS 18+). A stand-in
    // left the real art showing behind the zoom, the picture twice when swiping back.
    <View style={{ width, height: heroHeight(width) }}>
      <Link href={`/movie/${movie.id}`} asChild>
        <Link.Trigger>
          <RNPressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={movie.title}
          >
            {/* Clip each page's art to its own width (the stretch on pull-down also widens it, which
          would spill over the next page) while leaving room above for that stretch. */}
            <View style={[styles.artClip, { height: STRETCH_ROOM + artH }]} pointerEvents="none">
              <View style={{ height: STRETCH_ROOM }} />
              <Link.AppleZoom>
                <View style={{ height: artH }}>
                  <KeyArt
                    uri={movie.backdropUrl ?? movie.posterUrl}
                    pageColor={colors.canvas}
                    height={artH}
                    topInset={insets.top}
                    scrollY={scrollY}
                    fade={0.42}
                    solid={0.1}
                    scrim={0.85}
                    scrimDepth={170}
                  />
                  {/* Darkens the foot of bright posters so a white logo and the blurb stay readable. */}
                  <View style={[styles.footShade, { height: Math.round(artH * 0.62) }]}>
                    <Fade color={colors.canvas} strength={0.8} />
                  </View>
                </View>
              </Link.AppleZoom>
            </View>
            <View style={styles.foot} pointerEvents="box-none">
              <View style={styles.headline} pointerEvents="none">
                <MovieTitle
                  movie={movie}
                  width={Math.min(width - space.xxxl * 2, 280)}
                  height={88}
                  titleStyle={styles.title}
                />
                <MovieMeta movie={movie} />
                {blurb ? (
                  <Text style={styles.blurb} numberOfLines={3}>
                    {blurb}
                  </Text>
                ) : null}
              </View>
              <Pressable
                style={styles.cta}
                onPress={book}
                accessibilityRole="button"
                accessibilityLabel={`${movie.title} — ${t('home.book').toLowerCase()}`}
              >
                <Text style={styles.ctaText}>{t('home.book')}</Text>
              </Pressable>
            </View>
          </RNPressable>
        </Link.Trigger>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  artClip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -STRETCH_ROOM,
    overflow: 'hidden',
  },
  footShade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  // Logo, facts, blurb and the button, centred over the poster's foot; the dots sit under them.
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: DOTS_ROOM,
    alignItems: 'center',
    gap: space.lg + 2,
  },
  headline: { alignItems: 'center', gap: 10, paddingHorizontal: space.xxl },
  title: { ...type.largeTitle, fontSize: 30, lineHeight: 36 },
  blurb: { ...type.caption, color: colors.body, textAlign: 'center' },
  // Full width like the movie page's button.
  cta: {
    alignSelf: 'stretch',
    marginHorizontal: space.lg,
    backgroundColor: colors.action,
    borderRadius: radius.pill,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { ...type.headline, color: colors.onAction },
  dots: {
    position: 'absolute',
    bottom: space.sm,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  pip: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.pip },
  pipOn: { width: 18, backgroundColor: colors.ink },
});
