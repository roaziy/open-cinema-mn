import { Link } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { MovieSummary } from '@/shared';
import { colors, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Poster } from './poster';
import { Pressable } from './pressable';

const CARD_WIDTH = 132;

type Props = {
  title: string;
  movies: MovieSummary[];
  /** Second caption line under the title. */
  caption: (m: MovieSummary) => string;
};

export function PosterRow({ title, movies, caption }: Props) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      <FlatList
        data={movies}
        keyExtractor={(m) => m.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          // The Link pushes, so iOS's zoom (the poster flying into the movie page's key art)
          // gets its source; a router.push from a handler cannot carry it. Its native view is
          // display: contents, so the View holds the row's place.
          <View style={styles.card}>
            <Link href={`/movie/${item.id}`} asChild>
              <Link.Trigger>
                <Pressable
                  style={styles.cardInner}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                >
                  <Link.AppleZoom>
                    <View>
                      <Poster uri={item.posterUrl} width={CARD_WIDTH} />
                    </View>
                  </Link.AppleZoom>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.caption} numberOfLines={1}>
                    {caption(item)}
                  </Text>
                </Pressable>
              </Link.Trigger>
            </Link>
          </View>
        )}
      />
    </View>
  );
}

export function PosterRowSkeleton({ children }: { children: React.ReactNode }) {
  return <View style={styles.list}>{children}</View>;
}

const styles = StyleSheet.create({
  section: { gap: space.md, marginTop: space.xxl },
  heading: { ...type.title, color: colors.ink, paddingHorizontal: space.lg },
  list: { paddingHorizontal: space.lg, gap: space.md, flexDirection: 'row' },
  card: { width: CARD_WIDTH },
  cardInner: { width: CARD_WIDTH, gap: space.xs },
  name: { ...type.bodyMedium, color: colors.ink, marginTop: space.sm, minHeight: 42 },
  caption: { ...type.caption, color: colors.muted },
});
