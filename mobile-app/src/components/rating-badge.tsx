import { Platform, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import type { AgeRating } from '@/shared';
import { colors } from '@/theme/tokens';

/**
 * An MPA rating the way posters print it: the letters in a heavy serif inside a rounded, outlined
 * box. Drawn in type, no rating-board artwork.
 */
export function RatingBadge({ rating }: { rating: AgeRating }) {
  const { t } = useI18n();
  return (
    <View style={styles.box} accessible accessibilityLabel={`${t('movie.age')}: ${rating}`}>
      <Text style={styles.text} allowFontScaling={false}>
        {rating}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 26,
    minWidth: 42,
    paddingHorizontal: 9,
    borderRadius: 7,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.32)',
    backgroundColor: 'rgba(0,0,0,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The system serif (New York on iOS) has real heavy weights, so fontWeight is safe here, unlike
  // the app's own fonts.
  text: {
    fontFamily: Platform.select({ ios: 'ui-serif', default: 'serif' }),
    fontWeight: Platform.select({ ios: '900', default: '700' }),
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: 0.3,
    color: colors.ink,
    includeFontPadding: false,
  },
});
