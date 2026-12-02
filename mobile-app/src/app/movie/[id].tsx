import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { Play } from 'lucide-react-native';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  Easing,
  Linking,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useReducedMotion,
  useScrollOffset,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { KeyArt, keyArtHeight } from '@/components/key-art';
import { MovieMeta, MovieTitle } from '@/components/movie-headline';
import { PosterRow } from '@/components/poster-row';
import { Pressable } from '@/components/pressable';
import { RatingBadge } from '@/components/rating-badge';
import { ShowtimeDays } from '@/components/showtime-days';
import { ShowtimeGroups } from '@/components/showtime-groups';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { TrailerBanner } from '@/components/trailer-banner';
import { useI18n } from '@/i18n';
import { useBranchId } from '@/lib/branch';
import { useFromPrice, useMovie, useMovies, useShowDays, useShowtimes } from '@/lib/catalog';
import { formatDuration, formatMonthDay, nextUbDays } from '@/lib/format';
import { genreNames, mainGenre } from '@/lib/genres';
import { groupByBranch } from '@/lib/showtime-groups';
import { similarMovies } from '@/lib/similar';
import { AGE_RATING_NOTE } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

const PULL_UP = 64;
/** A title logo sits on the art's fade, like a poster's; the facts start where the art ends. */
const LOGO_PULL_UP = 120;
/** iOS 26+: the system draws its own glass under a bar with a title. */
const LIQUID_GLASS = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 26;
const PILL = 40;
/** Lines of the story shown before "read more". */
const STORY_LINES = 4;
/**
 * The bar's title fades in and out on a clock, not with the scroll, so a fast flick and a slow
 * drag look the same: the vendor app's header timing (in 280ms on a fast-start curve, out 170ms).
 */
const TITLE_IN_MS = 280;
const TITLE_OUT_MS = 170;
const TITLE_EASE = Easing.bezier(0.05, 0.55, 0.75, 0.9);

export default function MovieScreen() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const scheduleY = useRef(0);
  // `branch`: opened from a cinema's page, its showings are picked first.
  const { id, branch } = useLocalSearchParams<{ id: string; branch?: string }>();
  const movie = useMovie(id);
  const days = useMemo(() => nextUbDays(7), []);
  // Open on the first day that has showings, until the viewer picks one.
  const [picked, setPicked] = useState<string | null>(null);
  const showDays = useShowDays(id, days, movie.isSuccess);
  const date = picked ?? showDays[0] ?? (days[0] as string);
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState(0);
  // 2:3 like a poster, so the art carries the top of the page.
  const artHeight = keyArtHeight(width);
  const preferred = useBranchId();
  const shows = useShowtimes(id, date);
  // Previous day's cards linger as placeholder data: never show or open them under a new chip.
  const loading = shows.isPending || shows.isPlaceholderData;
  const groups = useMemo(() => groupByBranch(shows.data ?? [], preferred), [shows.data, preferred]);
  // "From" price: cheapest bookable slot across the loaded week (also covers presale for soon films).
  const fromPrice = useFromPrice(id, days, movie.isSuccess);
  // "Similar films" at the foot: from the lists the home screen already holds.
  const showing = useMovies('now').data;
  const upcoming = useMovies('soon').data;
  const similar = useMemo(
    () => (movie.data ? similarMovies(movie.data, [...(showing ?? []), ...(upcoming ?? [])]) : []),
    [movie.data, showing, upcoming],
  );

  const header = (
    <Bar scrollY={scrollY} at={artHeight - insets.top - 120} title={movie.data?.title ?? ''} />
  );

  if (movie.isPending || movie.isError) {
    return (
      <View style={styles.root}>
        <View style={{ paddingTop: insets.top + 72, paddingHorizontal: space.lg, gap: space.md }}>
          {movie.isError ? (
            <ErrorState error={movie.error} onRetry={() => movie.refetch()} />
          ) : (
            <>
              <Skeleton height={320} radius={radius.panel} />
              <Skeleton width={240} height={34} />
              <Skeleton width={180} height={16} />
            </>
          )}
        </View>
        {header}
      </View>
    );
  }

  const m = movie.data;
  // Plain black page: the art carries the film's colour, the page does not.
  const page = colors.canvas;
  const soon = m.status === 'soon';
  const noTickets = soon && fromPrice === null;
  const trailerUrl = m.trailerUrl;
  // The story, in its own card under the header: the full synopsis, else the admin's short one.
  const story = m.synopsis.trim() || m.shortSynopsis.trim();
  const pull = m.logoUrl ? LOGO_PULL_UP : PULL_UP;
  const longStory = lines > STORY_LINES;
  const opens = t('movie.opens', { date: formatMonthDay(m.releaseDate, locale) });
  return (
    <View style={[styles.root, { backgroundColor: page }]}>
      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.lg }}
      >
        <View style={{ height: artHeight }}>
          {/* Where a poster's zoom lands: an empty stand-in the art's size, behind it. The zoom
              wraps its target in a native view of its own, which hid the trailer pill and froze
              the trailer when that target was the art itself. */}
          <Link.AppleZoomTarget>
            <View style={StyleSheet.absoluteFill} pointerEvents="none" />
          </Link.AppleZoomTarget>
          <KeyArt
            uri={m.backdropUrl ?? m.posterUrl}
            pageColor={page}
            height={artHeight}
            topInset={insets.top}
            scrollY={scrollY}
          >
            <TrailerBanner url={trailerUrl} width={width} height={artHeight} />
          </KeyArt>
          {trailerUrl ? (
            <Pressable
              style={[styles.trailer, { bottom: pull + space.md }]}
              onPress={() => {
                Linking.openURL(trailerUrl).catch(() => {});
              }}
              accessibilityRole="link"
            >
              <Play size={16} color={colors.ink} fill={colors.ink} strokeWidth={2} />
              <Text style={styles.trailerText}>{t('movie.trailer')}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.titleBlock, { marginTop: -pull }]}>
          <MovieTitle movie={m} width={Math.min(width - space.xxxl * 2, 300)} height={112} />
          <MovieMeta movie={m} />
          {soon ? <Text style={styles.opens}>{opens}</Text> : null}

          {noTickets ? (
            <View style={styles.openChip}>
              <Text style={styles.openChipText}>{opens}</Text>
            </View>
          ) : (
            <Pressable
              style={styles.cta}
              // A JS-side press: Reanimated's scrollTo is UI-thread only and did nothing here.
              onPress={() =>
                scrollRef.current?.scrollTo({ y: scheduleY.current, animated: !still })
              }
              accessibilityRole="button"
            >
              <Text style={styles.ctaText}>{t('movie.buy')}</Text>
            </Pressable>
          )}
        </View>

        {/* The film's facts as one card of rows, its story at the foot. */}
        <View style={styles.details}>
          <Fact label={t('movie.duration')} value={formatDuration(m.durationMin, t)} first />
          <Fact label={t('movie.release')} value={formatMonthDay(m.releaseDate, locale)} />
          <Fact label={<RatingBadge rating={m.ageRating} />} value={AGE_RATING_NOTE[m.ageRating]} />
          <Fact label={t('movie.genre')} value={genreNames(m, locale).join(', ') || '-'} />
          {story ? (
            <View style={styles.story}>
              <View>
                <Text style={styles.storyText} numberOfLines={open ? undefined : STORY_LINES}>
                  {story}
                </Text>
                {/* Unclamped copy, invisible: counts the lines so "read more" shows only when cut. */}
                <Text
                  style={[styles.storyText, styles.measure]}
                  onTextLayout={(e) => setLines(e.nativeEvent.lines.length)}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {story}
                </Text>
              </View>
              {longStory ? (
                <Pressable
                  style={styles.more}
                  onPress={() => setOpen((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                >
                  <Text style={styles.moreText}>
                    {open ? t('movie.readLess') : t('movie.readMore')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>

        {noTickets ? null : (
          <View
            style={styles.schedule}
            onLayout={(e) => {
              // Land the heading just under the top bar (insets.top + 56).
              scheduleY.current = Math.max(0, e.nativeEvent.layout.y - insets.top - 56);
            }}
          >
            <Text style={styles.heading}>{t('movie.schedule')}</Text>
            <View style={styles.daysBleed}>
              <ShowtimeDays days={days} value={date} onChange={setPicked} open={showDays} />
            </View>
            <ShowtimeGroups
              groups={groups}
              durationMin={m.durationMin}
              loading={loading}
              error={shows.isError ? shows.error : null}
              onRetry={() => shows.refetch()}
              onPick={(slot) => router.push(`/showtime/${slot.id}`)}
              initialBranch={branch ?? null}
            />
          </View>
        )}

        {similar.length > 0 ? (
          <PosterRow
            title={t('movie.similar')}
            movies={similar}
            caption={(x) => [x.ageRating, mainGenre(x, locale)].filter(Boolean).join(' · ')}
          />
        ) : null}
      </Animated.ScrollView>

      {header}
    </View>
  );
}

/**
 * The native bar over the key art: clear at rest; once the art has scrolled past `at` the system
 * title fades in on a clock (TITLE_IN_MS), and out again (TITLE_OUT_MS) when it comes back. Its
 * colour steps frame by frame; only this renders again. With a title, iOS 26 lays its own glass
 * band under the bar, so the title is set only while it is showing: never over the art at rest.
 */
function Bar({ scrollY, at, title }: { scrollY: SharedValue<number>; at: number; title: string }) {
  const still = useReducedMotion();
  const [past, setPast] = useState(false);
  useAnimatedReaction(
    () => scrollY.get() > at,
    (now, before) => {
      if (now !== before) scheduleOnRN(setPast, now);
    },
    [at],
  );
  const [level, setLevel] = useState(0);
  const levelRef = useRef(0);
  useEffect(() => {
    const from = levelRef.current;
    const to = past ? 1 : 0;
    const duration = (past ? TITLE_IN_MS : TITLE_OUT_MS) * Math.abs(to - from);
    if (still || duration === 0) {
      levelRef.current = to;
      setLevel(to);
      return;
    }
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const v = from + (to - from) * TITLE_EASE(p);
      levelRef.current = v;
      setLevel(v);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [past, still]);
  const alpha = Math.round(level * 255)
    .toString(16)
    .padStart(2, '0');
  const showing = level > 0.01;
  return (
    <Stack.Screen
      options={{
        title: showing ? title : '',
        headerTitleStyle: { fontFamily: fonts.medium, color: `${colors.ink}${alpha}` },
        // Before iOS 26 there is no glass band under a titled bar: the system blur stands in.
        headerBlurEffect: !LIQUID_GLASS && showing ? 'systemChromeMaterialDark' : 'none',
      }}
    />
  );
}

/** One row of the facts card: what on the left, its value on the right; rows split by hairlines. */
function Fact({
  label,
  value,
  first = false,
}: {
  label: ReactNode;
  value: string;
  first?: boolean;
}) {
  return (
    <View style={[styles.fact, !first && styles.factRule]}>
      <View style={styles.factLabel}>
        {typeof label === 'string' ? <Text style={styles.factLabelText}>{label}</Text> : label}
      </View>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  trailer: {
    position: 'absolute',
    alignSelf: 'center',
    height: PILL,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.scrim,
    borderWidth: 1,
    borderColor: colors.scrimBorder,
  },
  trailerText: { ...type.bodyMedium, color: colors.ink },
  // Centred, like the home hero: the art above carries the page.
  titleBlock: {
    paddingHorizontal: space.lg,
    gap: space.md,
    alignItems: 'center',
  },
  opens: { ...type.bodyMedium, color: colors.body, textAlign: 'center' },
  cta: {
    height: 54,
    marginTop: space.xs,
    alignSelf: 'stretch',
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.action,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { ...type.headline, color: colors.onAction },
  openChip: {
    alignSelf: 'center',
    height: 40,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.chipFill,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    justifyContent: 'center',
  },
  openChipText: { ...type.bodyMedium, color: colors.ink },
  // The facts card: one borderless surface, rows split by hairlines, the story at its foot.
  details: {
    marginTop: space.xxl,
    marginHorizontal: space.lg,
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
  },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14 },
  factRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  factLabel: { width: '38%', alignItems: 'flex-start' },
  factLabelText: { ...type.bodyMedium, color: colors.ink },
  factValue: { ...type.body, color: colors.body, flex: 1 },
  story: {
    gap: space.sm,
    paddingTop: space.md,
    paddingBottom: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  storyText: { ...type.body, color: colors.muted },
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  more: { alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center' },
  moreText: { ...type.bodyMedium, color: colors.ink },
  schedule: { marginTop: space.xxl, paddingHorizontal: space.lg, gap: space.lg },
  heading: { ...type.title, color: colors.ink },
  // The day chips scroll edge to edge: cancel the section gutter (they pad themselves).
  daysBleed: { marginHorizontal: -space.lg },
});
