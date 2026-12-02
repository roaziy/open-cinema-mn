import { Image } from 'expo-image';
import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { Map as MapIcon, MapPin, Navigation } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { BranchPhoto } from '@/components/branch-photo';
import { CinemaMap } from '@/components/cinema-map';
import { Fade } from '@/components/fade';
import { Poster } from '@/components/poster';
import { Pressable } from '@/components/pressable';
import { RatingBadge } from '@/components/rating-badge';
import { ShowtimeDays } from '@/components/showtime-days';
import { pairs, Slot } from '@/components/showtime-groups';
import { Skeleton } from '@/components/skeleton';
import { EmptyState, ErrorState } from '@/components/state-views';
import { useI18n } from '@/i18n';
import { useBranchDay, useBranches, useBranchShowDays } from '@/lib/catalog';
import { nextUbDays } from '@/lib/format';
import { mainGenre } from '@/lib/genres';
import { mediaUrl } from '@/lib/http';
import type { Branch, MovieShowtimes } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

const MAP_H = 200;

/** The cinema in the maps app (Apple Maps on iOS, Google Maps elsewhere). */
const openMap = (b: Branch) =>
  Linking.openURL(
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?ll=${b.lat},${b.lng}&q=${encodeURIComponent(b.name)}`
      : `geo:${b.lat},${b.lng}?q=${b.lat},${b.lng}(${encodeURIComponent(b.name)})`,
  ).catch(() => {});

/** Directions to the cinema, by car, from wherever the phone is. */
const openDirections = (b: Branch) =>
  Linking.openURL(
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${b.lat},${b.lng}&dirflg=d`
      : `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`,
  ).catch(() => {});

/**
 * One cinema: its building photo (stretching on pull-down) with name and address, a map with
 * the ways to get there, then its schedule: a day, and each film's times that day.
 */
export default function CinemaScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const branch = useBranches().data?.find((b) => b.id === id);
  const days = useMemo(() => nextUbDays(7), []);
  const open = useBranchShowDays(id, days);
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? open[0] ?? (days[0] as string);
  const day = useBranchDay(id, date);
  const photoH = Math.round(width * 0.78);

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);
  // Pulled down, the photo grows to fill the gap instead of showing bare page above it.
  const stretch = useAnimatedStyle(() => {
    const pull = Math.max(0, -scrollY.get());
    return pull === 0
      ? { transform: [{ translateY: 0 }, { scale: 1 }] }
      : { transform: [{ translateY: -pull / 2 }, { scale: (photoH + pull) / photoH }] };
  });
  // Once the photo has scrolled away the bar takes the cinema's name (and iOS its glass).
  const [scrolled, setScrolled] = useState(false);
  useAnimatedReaction(
    () => scrollY.get() > photoH - insets.top - 100,
    (now, before) => {
      if (now !== before) scheduleOnRN(setScrolled, now);
    },
    [photoH, insets.top],
  );

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          title: scrolled && branch ? branch.name : '',
          headerTitleStyle: { fontFamily: fonts.medium, color: colors.ink },
        }}
      />
      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + space.lg }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ height: photoH }}>
          <Animated.View style={[StyleSheet.absoluteFill, stretch]}>
            {branch ? (
              <BranchPhoto
                branch={branch}
                style={StyleSheet.absoluteFill}
                iconSize={36}
                iconInset={90}
              />
            ) : (
              <Skeleton height={photoH} radius={0} />
            )}
          </Animated.View>
          <View style={styles.photoFade} pointerEvents="none">
            <Fade color={colors.canvas} />
          </View>
          {branch ? (
            <View style={styles.head}>
              <Text style={styles.name} accessibilityRole="header">
                {branch.name}
              </Text>
              <View style={styles.addrRow}>
                <MapPin size={14} color={colors.body} strokeWidth={2} />
                <Text style={styles.addr}>{branch.address}</Text>
              </View>
            </View>
          ) : null}
        </View>

        {branch ? (
          <View style={styles.mapCard}>
            <CinemaMap
              lat={branch.lat}
              lng={branch.lng}
              name={branch.name}
              width={width - space.lg * 2}
              height={MAP_H}
              onPress={() => openMap(branch)}
            />
            <View style={styles.mapActions}>
              <Pressable
                style={[styles.mapBtn, styles.mapBtnQuiet]}
                onPress={() => openMap(branch)}
                accessibilityRole="link"
              >
                <MapIcon size={16} color={colors.ink} strokeWidth={2} />
                <Text style={styles.mapBtnText}>{t('cinema.map')}</Text>
              </Pressable>
              <Pressable
                style={[styles.mapBtn, styles.mapBtnMain]}
                onPress={() => openDirections(branch)}
                accessibilityRole="link"
              >
                <Navigation size={16} color={colors.onAction} strokeWidth={2} />
                <Text style={[styles.mapBtnText, { color: colors.onAction }]}>
                  {t('cinema.directions')}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.days}>
          <ShowtimeDays days={days} value={date} onChange={setPicked} open={open} />
        </View>

        <View style={styles.body}>
          <Text style={styles.label}>{t('cinema.films')}</Text>
          {day.isPending ? (
            <Skeleton height={260} radius={radius.panel} />
          ) : day.isError ? (
            <ErrorState error={day.error} onRetry={() => day.refetch()} />
          ) : day.data.length === 0 ? (
            <EmptyState title={t('showtimes.empty')} hint={t('showtimes.emptyHint')} />
          ) : (
            day.data.map((d) => <FilmDay key={d.movie.id} day={d} branchId={id} />)
          )}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

/** One film at this cinema on the day: poster, title, rating and main genre, then its times. */
function FilmDay({ day, branchId }: { day: MovieShowtimes; branchId: string }) {
  const { locale } = useI18n();
  const m = day.movie;
  const genre = mainGenre(m, locale);
  return (
    <View style={styles.film}>
      {/* A Link, so the poster zooms into the movie page's key art (iOS 18+). */}
      <Link href={`/movie/${m.id}?branch=${branchId}`} asChild>
        <Link.Trigger>
          <Pressable style={styles.filmTop} accessibilityRole="button" accessibilityLabel={m.title}>
            {/* The film's own art, blurred and dimmed behind its head, melting into the card. */}
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <Image
                source={mediaUrl(m.backdropUrl ?? m.posterUrl)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                blurRadius={60}
                transition={200}
              />
              <View style={styles.filmDim} />
              <View style={styles.filmFade}>
                <Fade color={colors.surface} />
              </View>
            </View>
            <Link.AppleZoom>
              <View>
                <Poster uri={m.posterUrl} width={76} radius={10} />
              </View>
            </Link.AppleZoom>
            <View style={styles.filmText}>
              <View style={styles.titleRow}>
                <Text style={styles.filmTitle} numberOfLines={2}>
                  {m.title}
                </Text>
                <RatingBadge rating={m.ageRating} />
              </View>
              {genre ? (
                <View style={styles.genres}>
                  <View style={styles.genre}>
                    <Text style={styles.genreText}>{genre}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </Pressable>
        </Link.Trigger>
      </Link>
      <View style={styles.grid}>
        {pairs(day.showtimes).map((row) => (
          <View key={row[0].id} style={styles.gridRow}>
            {row.map((s) => (
              <Slot
                key={s.id}
                slot={s}
                durationMin={m.durationMin}
                onPress={() => router.push(`/showtime/${s.id}`)}
              />
            ))}
            {row.length === 1 ? <View style={styles.slotSpace} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  head: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.md, gap: 4 },
  name: { ...type.title, color: colors.ink },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  addr: { ...type.caption, color: colors.body, flex: 1 },
  // The map and its two ways there: one card, the map its top.
  mapCard: {
    marginTop: space.lg,
    marginHorizontal: space.lg,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  mapActions: { flexDirection: 'row', gap: space.sm, padding: space.md },
  mapBtn: {
    flex: 1,
    height: 46,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mapBtnQuiet: { backgroundColor: colors.fill },
  mapBtnMain: { backgroundColor: colors.action },
  mapBtnText: { ...type.bodyMedium, color: colors.ink },
  days: { marginTop: space.xxl },
  body: { paddingHorizontal: space.lg, marginTop: space.xl, gap: space.md },
  label: { ...type.footnote, fontSize: 13, color: colors.muted },
  // A film's day: one borderless card, the film on top, its times under a hairline.
  film: {
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  filmDim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' },
  filmFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  filmTop: { flexDirection: 'row', gap: space.md, padding: space.md },
  filmText: { flex: 1, gap: space.sm, paddingTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  filmTitle: { flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // Filled, not outlined: a hairline alone washes out over the blurred art.
  genre: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.chipFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.chipBorder,
    justifyContent: 'center',
  },
  genreText: { ...type.caption, fontSize: 12, color: colors.ink },
  grid: {
    padding: space.md,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  gridRow: { flexDirection: 'row', gap: space.sm },
  slotSpace: { flex: 1 },
});
