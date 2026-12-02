import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { type SharedValue, useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useI18n } from '@/i18n';
import { mediaUrl } from '@/lib/http';
import type { MovieDetail } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';
import { Fade } from './fade';
import { MovieMeta, MovieTitle } from './movie-headline';
import { Pressable } from './pressable';
import { TrailerBanner } from './trailer-banner';

/** How much of the next card shows at the edge, so the row reads as one that scrolls. */
const PEEK = 28;

/**
 * The three trending films as big cards, one at a time (the next one peeking): the film's art,
 * its rank and where it stands (showing / pre-order / soon), its logo and facts. The card in
 * front plays its trailer like the movie page banner, only while the row is on screen.
 */
export function TrendingRow({
  movies,
  presale,
  scrollY,
}: {
  movies: MovieDetail[];
  /** Films that can already be booked before they open. */
  presale: Set<string>;
  /** The home list's scroll offset: the trailer plays only while this row is in view. */
  scrollY: SharedValue<number>;
}) {
  const { t } = useI18n();
  const { width, height: screenH } = useWindowDimensions();
  const cardW = width - space.lg * 2 - PEEK;
  const cardH = Math.round(cardW * 0.78);
  const step = cardW + space.md;
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const top = useSharedValue(Number.POSITIVE_INFINITY);
  useAnimatedReaction(
    () => {
      const y = top.get() - scrollY.get();
      return y < screenH * 0.75 && y + cardH > screenH * 0.2;
    },
    (now, before) => {
      if (now !== before) scheduleOnRN(setInView, now);
    },
    [screenH, cardH],
  );
  const where = (m: MovieDetail): string =>
    m.status === 'now'
      ? t('home.badgeNow')
      : presale.has(m.id)
        ? t('home.badgePresale')
        : t('home.badgeSoon');

  return (
    <View style={styles.section} onLayout={(e) => top.set(e.nativeEvent.layout.y)}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('home.trending')}
      </Text>
      <FlatList
        data={movies}
        keyExtractor={(m) => m.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={styles.list}
        onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / step))}
        renderItem={({ item, index }) => (
          // A Link, so the whole card zooms into the movie page's key art (iOS 18+).
          <View style={{ width: cardW, height: cardH }}>
            <Link href={`/movie/${item.id}`} asChild>
              <Link.Trigger withAppleZoom>
                <Pressable
                  style={StyleSheet.flatten([styles.card, { width: cardW, height: cardH }])}
                  accessibilityRole="button"
                  accessibilityLabel={`${index + 1}. ${item.title}, ${where(item)}`}
                >
                  <Image
                    source={mediaUrl(item.backdropUrl ?? item.posterUrl)}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    transition={200}
                  />
                  {index === active && inView ? (
                    <TrailerBanner url={item.trailerUrl} width={cardW} height={cardH} />
                  ) : null}
                  <View style={styles.foot} pointerEvents="none">
                    <Fade color="#000000" strength={0.88} />
                  </View>
                  {/* The rank hangs from the card's top edge like a tab. */}
                  <View style={styles.tab} pointerEvents="none">
                    <Text style={styles.tabText}>{index + 1}</Text>
                  </View>
                  {/* Not yet open: pre-order or soon, top right across from the rank. Showing needs no label. */}
                  {item.status === 'now' ? null : (
                    <View style={styles.where} pointerEvents="none">
                      <View style={styles.dot} />
                      <Text style={styles.whereText}>{where(item)}</Text>
                    </View>
                  )}
                  <View style={styles.headline} pointerEvents="none">
                    <MovieTitle
                      movie={item}
                      width={Math.min(cardW - space.xxl * 2, 220)}
                      height={60}
                      titleStyle={styles.title}
                    />
                    <MovieMeta movie={item} />
                  </View>
                </Pressable>
              </Link.Trigger>
            </Link>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md, marginTop: space.xxl },
  heading: { ...type.title, color: colors.ink, paddingHorizontal: space.lg },
  list: { paddingHorizontal: space.lg, gap: space.md },
  // One borderless surface with continuous corners; the art and trailer fill it.
  card: {
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },
  tab: {
    position: 'absolute',
    top: 0,
    left: space.lg,
    width: 34,
    height: 44,
    paddingBottom: 6,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  tabText: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.onAction,
    fontVariant: ['tabular-nums'],
  },
  where: {
    position: 'absolute',
    top: space.md,
    right: space.md,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.action },
  whereText: { ...type.footnote, fontSize: 12, color: colors.ink },
  headline: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    alignItems: 'center',
    gap: space.sm,
  },
  title: { ...type.title, textAlign: 'center' },
});
