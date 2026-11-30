import { Image } from 'expo-image';
import { useState } from 'react';
import { type StyleProp, StyleSheet, Text, type TextStyle, View } from 'react-native';
import { useI18n } from '@/i18n';
import { formatDuration } from '@/lib/format';
import { mediaUrl } from '@/lib/http';
import { dotDate, type MovieSummary } from '@/shared';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';
import { RatingBadge } from './rating-badge';

/**
 * The film's own title logo, whole and centred in a `width` × `height` box, sitting on its foot;
 * the text title while there is no logo (or it fails to load). Read out as the title either way.
 */
export function MovieTitle({
  movie,
  width,
  height,
  titleStyle,
}: {
  movie: Pick<MovieSummary, 'title' | 'logoUrl'>;
  width: number;
  height: number;
  titleStyle?: StyleProp<TextStyle>;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (movie.logoUrl && movie.logoUrl !== failed) {
    const url = movie.logoUrl;
    return (
      <View
        style={{ width, height }}
        accessible
        accessibilityRole="header"
        accessibilityLabel={movie.title}
      >
        {/* A dark, blurred copy of the logo's own shape behind it: keeps a white logo legible on a
            bright poster, drawn once (a layer shadow would be recomputed every frame). */}
        <Image
          source={mediaUrl(url)}
          style={[StyleSheet.absoluteFill, styles.halo]}
          contentFit="contain"
          contentPosition="bottom"
          tintColor="#000000"
          blurRadius={10}
        />
        <Image
          source={mediaUrl(url)}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          contentPosition="bottom"
          transition={200}
          onError={() => setFailed(url)}
        />
      </View>
    );
  }
  return (
    <Text style={[styles.title, titleStyle]} numberOfLines={3} accessibilityRole="header">
      {movie.title}
    </Text>
  );
}

/** Rating • running time • release date (2026.11.06), one quiet centred line. */
export function MovieMeta({
  movie,
}: {
  movie: Pick<MovieSummary, 'ageRating' | 'durationMin' | 'releaseDate'>;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.meta}>
      <RatingBadge rating={movie.ageRating} />
      <Text style={styles.dot} accessibilityElementsHidden>
        •
      </Text>
      <Text style={styles.fact}>{formatDuration(movie.durationMin, t)}</Text>
      <Text style={styles.dot} accessibilityElementsHidden>
        •
      </Text>
      <Text style={styles.fact}>{dotDate(movie.releaseDate)}</Text>
    </View>
  );
}

/** The header's blurb: the admin's short one, else the synopsis (clamp it where shown). */
export const blurbOf = (m: Pick<MovieSummary, 'shortSynopsis' | 'synopsis'>): string =>
  m.shortSynopsis.trim() || m.synopsis.trim();

const styles = StyleSheet.create({
  halo: { opacity: 0.55 },
  title: {
    ...type.largeTitle,
    color: colors.ink,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 12,
  },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  fact: { ...type.body, color: colors.body, fontVariant: ['tabular-nums'] },
  dot: { ...type.caption, color: colors.muted },
});
