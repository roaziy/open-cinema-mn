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
  // About the meta line's height, so it reads as one of the facts and stays under the logo.
  box: {
    height: 19,
    minWidth: 28,
    paddingHorizontal: 5,
    borderRadius: 5,
    borderCurve: 'continuous',
    borderWidth: 1.25,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(0,0,0,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The system serif (New York on iOS) has real heavy weights, so fontWeight is safe here, unlike
  // the app's own fonts.
  text: {
    fontFamily: Platform.select({ ios: 'ui-serif', default: 'serif' }),
    fontWeight: Platform.select({ ios: '900', default: '700' }),
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: 0.2,
    color: colors.ink,
    includeFontPadding: false,
  },
});
