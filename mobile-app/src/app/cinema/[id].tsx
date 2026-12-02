import { router, Stack, useLocalSearchParams } from 'expo-router';
import { MapPin, Navigation } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BranchPhoto } from '@/components/branch-photo';
import { Fade } from '@/components/fade';
import { Poster } from '@/components/poster';
import { Pressable } from '@/components/pressable';
import { Skeleton } from '@/components/skeleton';
import { EmptyState, ErrorState } from '@/components/state-views';
import { useI18n } from '@/i18n';
import { useBranches, useBranchMovies } from '@/lib/catalog';
import { formatMonthDay } from '@/lib/format';
import type { Branch } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

/** Opens the cinema in Maps, to find the way there. */
const openMap = (b: Branch) =>
  Linking.openURL(
    `http://maps.apple.com/?ll=${b.lat},${b.lng}&q=${encodeURIComponent(b.name)}`,
  ).catch(() => {});

/**
 * One cinema: its building photo with name and address and a way to the map, then the films it
 * has shows of still ahead, two to a row. A film opens with this cinema's showings picked.
 */
export default function CinemaScreen() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const branch = useBranches().data?.find((b) => b.id === id);
  const films = useBranchMovies(id);
  const photoH = Math.round(width * 0.82);
  const tileW = Math.floor((width - space.lg * 2 - space.md) / 2);
  // Once the photo has scrolled away the bar takes the cinema's name (and iOS its glass), so
  // the films never run bare under the back button.
  const [scrolled, setScrolled] = useState(false);
  const barAt = photoH - insets.top - 120;

  return (
    <ScrollView
      style={styles.root}
      onScroll={(e) => {
        const now = e.nativeEvent.contentOffset.y > barAt;
        if (now !== scrolled) setScrolled(now);
      }}
      scrollEventThrottle={32}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + space.lg }}
      showsVerticalScrollIndicator={false}
    >
      <Stack.Screen
        options={{
          title: scrolled && branch ? branch.name : '',
          headerTitleStyle: { fontFamily: fonts.medium, color: colors.ink },
        }}
      />
      <View style={{ height: photoH }}>
        {branch ? (
          <BranchPhoto
            branch={branch}
            style={StyleSheet.absoluteFill}
            iconSize={40}
            iconInset={90}
          />
        ) : (
          <Skeleton height={photoH} radius={0} />
        )}
        <View style={styles.photoFade} pointerEvents="none">
          <Fade color={colors.canvas} />
        </View>
        {branch ? (
          <View style={styles.head}>
            <Text style={styles.name} accessibilityRole="header">
              {branch.name}
            </Text>
            <View style={styles.addrRow}>
              <MapPin size={15} color={colors.body} strokeWidth={2} />
              <Text style={styles.addr}>{branch.address}</Text>
            </View>
            <Pressable style={styles.map} onPress={() => openMap(branch)} accessibilityRole="link">
              <Navigation size={15} color={colors.ink} strokeWidth={2} />
              <Text style={styles.mapText}>{t('cinema.map')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text style={styles.heading}>{t('cinema.films')}</Text>
        {films.isPending ? (
          <View style={styles.grid}>
            {[0, 1].map((i) => (
              <Skeleton key={i} width={tileW} height={Math.round(tileW * 1.5)} radius={14} />
            ))}
          </View>
        ) : films.isError ? (
          <ErrorState error={films.error} onRetry={() => films.refetch()} />
        ) : films.data.length === 0 ? (
          <EmptyState title={t('cinema.empty')} />
        ) : (
          <View style={styles.grid}>
            {films.data.map((m) => (
              <Pressable
                key={m.id}
                style={{ width: tileW }}
                onPress={() => router.push(`/movie/${m.id}?branch=${id}`)}
                accessibilityRole="button"
                accessibilityLabel={m.title}
              >
                <Poster uri={m.posterUrl} width={tileW} />
                <Text style={styles.title} numberOfLines={2}>
                  {m.title}
                </Text>
                <Text style={styles.caption} numberOfLines={1}>
                  {m.status === 'soon'
                    ? t('home.opens', { date: formatMonthDay(m.releaseDate, locale) })
                    : [m.ageRating, m.genres[0]].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  head: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.md,
    gap: space.sm,
  },
  name: { ...type.largeTitle, fontSize: 30, lineHeight: 36, color: colors.ink },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  addr: { ...type.body, color: colors.body, flex: 1 },
  map: {
    alignSelf: 'flex-start',
    marginTop: space.xs,
    height: 36,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.chipFill,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mapText: { ...type.bodyMedium, color: colors.ink },
  body: { paddingHorizontal: space.lg, marginTop: space.xl, gap: space.md },
  heading: { ...type.title, color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, rowGap: space.xl },
  title: {
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
    marginTop: space.sm,
  },
  caption: { ...type.caption, color: colors.muted, marginTop: 2 },
});
