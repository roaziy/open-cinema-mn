import { useMemo } from 'react';
import { RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedRef, useScrollOffset } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CinemaRow } from '@/components/cinema-row';
import { HeroPager, heroHeight } from '@/components/hero-pager';
import { PosterRow, PosterRowSkeleton } from '@/components/poster-row';
import { ScreenEdge } from '@/components/screen-edge';
import { Skeleton } from '@/components/skeleton';
import { EmptyState, ErrorState } from '@/components/state-views';
import { TrendingRow } from '@/components/trending-row';
import { useI18n } from '@/i18n';
import { useMovies, useTrending } from '@/lib/catalog';
import { shortDay } from '@/lib/format';
import { mainGenre } from '@/lib/genres';
import { colors, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

export default function MoviesScreen() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const now = useMovies('now');
  const soon = useMovies('soon');
  // Both may be missing on an API from before them: their sections then simply do not show.
  const presale = useMovies('presale');
  const trending = useTrending();
  const presaleIds = useMemo(() => new Set((presale.data ?? []).map((m) => m.id)), [presale.data]);
  // Coming soon: not yet open and not bookable yet (those are under pre-order).
  const later = useMemo(
    () => soon.data?.filter((m) => !presaleIds.has(m.id)),
    [soon.data, presaleIds],
  );
  const refreshing = now.isRefetching || soon.isRefetching;
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollY = useScrollOffset(scrollRef);

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 44 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.muted}
            onRefresh={() => {
              now.refetch();
              soon.refetch();
              presale.refetch();
              trending.refetch();
            }}
          />
        }
      >
        {now.data ? (
          now.data.length === 0 ? (
            <View style={{ paddingTop: insets.top + 64 }}>
              <EmptyState title={t('home.empty')} />
            </View>
          ) : (
            <HeroPager movies={now.data.slice(0, 5)} scrollY={scrollY} />
          )
        ) : now.isError ? (
          <View style={{ paddingTop: insets.top + 64 }}>
            <ErrorState error={now.error} onRetry={() => now.refetch()} />
          </View>
        ) : (
          <HeroSkeleton top={insets.top} />
        )}

        {now.data && now.data.length > 0 ? (
          <PosterRow
            title={t('home.nowShowing')}
            movies={now.data}
            caption={(m) => mainGenre(m, locale) ?? ''}
          />
        ) : null}

        {trending.data && trending.data.length > 0 ? (
          <TrendingRow movies={trending.data} presale={presaleIds} scrollY={scrollY} />
        ) : null}

        {presale.data && presale.data.length > 0 ? (
          <PosterRow
            title={t('home.presale')}
            movies={presale.data}
            caption={(m) => t('movie.opens', { date: shortDay(m.releaseDate) })}
          />
        ) : null}

        {later ? (
          later.length > 0 ? (
            <PosterRow
              title={t('home.comingSoon')}
              movies={later}
              caption={(m) => t('movie.opens', { date: shortDay(m.releaseDate) })}
            />
          ) : null
        ) : soon.isError ? (
          <View style={styles.soonSkeleton}>
            <Text style={styles.soonTitle}>{t('home.comingSoon')}</Text>
            <ErrorState error={soon.error} onRetry={() => soon.refetch()} />
          </View>
        ) : (
          <View style={styles.soonSkeleton}>
            <Skeleton width={150} height={24} style={{ marginLeft: space.lg }} />
            <PosterRowSkeleton>
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} width={132} height={198} radius={14} />
              ))}
            </PosterRowSkeleton>
          </View>
        )}

        <CinemaRow />
      </Animated.ScrollView>
      <ScreenEdge scrollY={scrollY} from={heroHeight(width) - insets.top - 60} top={insets.top} />
    </View>
  );
}

function HeroSkeleton({ top }: { top: number }) {
  const { width } = useWindowDimensions();
  return (
    <View style={[styles.heroSkeleton, { height: heroHeight(width), paddingTop: top + 64 }]}>
      <Skeleton width={176} height={264} radius={18} />
      <Skeleton width={200} height={26} />
      <Skeleton width={140} height={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  heroSkeleton: { alignItems: 'center', gap: space.md },
  soonTitle: { ...type.title, color: colors.ink, paddingHorizontal: space.lg },
  soonSkeleton: { gap: space.md, marginTop: space.xxl },
});
