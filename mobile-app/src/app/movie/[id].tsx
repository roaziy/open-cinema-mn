import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Play } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useReducedMotion,
  useScrollOffset,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Fade } from '@/components/fade';
import { KeyArt } from '@/components/key-art';
import { MovieMeta, MovieTitle } from '@/components/movie-headline';
import { Pressable } from '@/components/pressable';
import { ShowtimeDays } from '@/components/showtime-days';
import { ShowtimeGroups } from '@/components/showtime-groups';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { TrailerBanner } from '@/components/trailer-banner';
import { useI18n } from '@/i18n';
import { useBranchId } from '@/lib/branch';
import { useFromPrice, useMovie, useShowDays, useShowtimes } from '@/lib/catalog';
import { formatDuration, formatMonthDay, nextUbDays } from '@/lib/format';
import { groupByBranch } from '@/lib/showtime-groups';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

const PULL_UP = 64;
/** A title logo sits on the art's fade, like a poster's; the facts start where the art ends. */
const LOGO_PULL_UP = 120;
const PILL = 40;
/** Scroll distance over which the bar's ground comes in, then again its title. */
const TITLE_FADE = 40;
/** Alpha steps of the native title over that distance. */
const TITLE_STEPS = 10;
/** The soft lower edge of the bar's ground, below the bar itself. */
const BAR_EDGE = 16;

export default function MovieScreen() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  const scheduleY = useRef(0);
  const { id } = useLocalSearchParams<{ id: string }>();
  const movie = useMovie(id);
  const days = useMemo(() => nextUbDays(7), []);
  // Open on the first day that has showings, until the viewer picks one.
  const [picked, setPicked] = useState<string | null>(null);
  const showDays = useShowDays(id, days, movie.isSuccess);
  const date = picked ?? showDays[0] ?? (days[0] as string);
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState(0);
  // As tall as the home hero's poster (2:3), so the art carries the top of the page.
  const artHeight = Math.min(Math.round(width * 1.5), 720);
  const preferred = useBranchId();
  const shows = useShowtimes(id, date);
  // Previous day's cards linger as placeholder data: never show or open them under a new chip.
  const loading = shows.isPending || shows.isPlaceholderData;
  const groups = useMemo(() => groupByBranch(shows.data ?? [], preferred), [shows.data, preferred]);
  // "From" price: cheapest bookable slot across the loaded week (also covers presale for soon films).
  const fromPrice = useFromPrice(id, days, movie.isSuccess);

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
  // The header's blurb: the admin's short one, else the synopsis itself (then it opens in place
  // and the section below, which would repeat it, is left out).
  const short = m.shortSynopsis.trim();
  const pull = m.logoUrl ? LOGO_PULL_UP : PULL_UP;
  const longSynopsis = lines > 3;
  const opens = t('movie.opens', { date: formatMonthDay(m.releaseDate, locale) });
  const fullSynopsis = (centered: boolean) => (
    <View style={styles.synopsisBox}>
      <View>
        <Text
          style={[styles.synopsis, centered && styles.centered]}
          numberOfLines={open ? undefined : 3}
        >
          {m.synopsis}
        </Text>
        {/* Unclamped copy, invisible: counts the lines so "read more" shows only when cut. */}
        <Text
          style={[styles.synopsis, styles.measure]}
          onTextLayout={(e) => setLines(e.nativeEvent.lines.length)}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {m.synopsis}
        </Text>
      </View>
      {longSynopsis ? (
        <Pressable
          style={[styles.more, centered && styles.moreCentered]}
          onPress={() => setOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
        >
          <Text style={styles.moreText}>{open ? t('movie.readLess') : t('movie.readMore')}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: page }]}>
      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
      >
        <View style={{ height: artHeight }}>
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
          {short ? (
            <Text style={[styles.synopsis, styles.centered]} numberOfLines={3}>
              {short}
            </Text>
          ) : m.synopsis ? (
            fullSynopsis(true)
          ) : null}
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

        {short && m.synopsis ? <View style={styles.section}>{fullSynopsis(false)}</View> : null}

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
            />
          </View>
        )}

        <View style={styles.section}>
          <View style={styles.grid}>
            <Tile label={t('movie.duration')} value={formatDuration(m.durationMin, t)} />
            <Tile label={t('movie.release')} value={formatMonthDay(m.releaseDate, locale)} />
          </View>
          <View style={styles.grid}>
            <Tile label={t('movie.age')} value={m.ageRating} />
            <Tile label={t('movie.genre')} value={m.genres.join(', ') || '-'} />
          </View>
        </View>
      </Animated.ScrollView>

      {header}
    </View>
  );
}

/**
 * The native bar over the key art: clear at first; as the art scrolls away its ground comes in
 * with the scroll (TITLE_FADE points ending at `at`), then the title (the next TITLE_FADE), as iOS
 * moves a bar from its clear to its standard look. The title stays the native one (font, push
 * animation); its colour steps through TITLE_STEPS alphas, one header update each, and only this
 * renders again. It is set only once the ground is solid: iOS 26 draws its own hard edge band
 * under any bar with a title, which must never land on the bare art.
 */
function Bar({ scrollY, at, title }: { scrollY: SharedValue<number>; at: number; title: string }) {
  const barHeight = useHeaderHeight();
  const [step, setStep] = useState(0);
  const ground = [at - TITLE_FADE, at];
  const words = [at, at + TITLE_FADE];
  useAnimatedReaction(
    () => Math.round(interpolate(scrollY.get(), words, [0, TITLE_STEPS], Extrapolation.CLAMP)),
    (now, before) => {
      if (now !== before) scheduleOnRN(setStep, now);
    },
    [at],
  );
  const fade = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), ground, [0, 1], Extrapolation.CLAMP),
  }));
  const alpha = Math.round((step / TITLE_STEPS) * 255)
    .toString(16)
    .padStart(2, '0');
  return (
    <>
      <Stack.Screen
        options={{
          title: step > 0 ? title : '',
          headerTitleStyle: { fontFamily: fonts.medium, color: `${colors.ink}${alpha}` },
        }}
      />
      {/* The page's own black under the bar, softened at its lower edge, so the title never
          sits on text. */}
      <Animated.View
        style={[styles.bar, { height: barHeight + BAR_EDGE }, fade]}
        pointerEvents="none"
      >
        <View style={styles.barGround} />
        <View style={styles.barEdge}>
          <Fade color={colors.canvas} to="top" />
        </View>
      </Animated.View>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue} numberOfLines={2}>
        {value}
      </Text>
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
  barGround: { flex: 1, backgroundColor: colors.canvas },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barEdge: { height: BAR_EDGE },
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
  section: { paddingHorizontal: space.lg, marginTop: space.xxl, gap: space.md },
  synopsisBox: { alignSelf: 'stretch' },
  synopsis: { ...type.body, color: colors.body, lineHeight: 23 },
  centered: { textAlign: 'center' },
  measure: { position: 'absolute', left: 0, right: 0, opacity: 0 },
  more: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  moreCentered: { alignSelf: 'center' },
  moreText: { ...type.bodyMedium, color: colors.ink },
  schedule: { marginTop: space.xxl, paddingHorizontal: space.lg, gap: space.lg },
  heading: { ...type.title, color: colors.ink },
  // The day chips scroll edge to edge: cancel the section gutter (they pad themselves).
  daysBleed: { marginHorizontal: -space.lg },
  grid: { flexDirection: 'row', gap: space.md },
  tile: {
    flex: 1,
    backgroundColor: colors.raised,
    borderRadius: radius.card,
    padding: space.lg,
    gap: 4,
  },
  tileLabel: { ...type.caption, color: colors.muted },
  tileValue: { ...type.bodyMedium, color: colors.ink },
});
