import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import type { AgeRating } from '@/shared';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/type';

/** An MPA rating in an outlined chip, set in the app's own face. */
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
    borderColor: colors.chipBorder,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.4,
    color: colors.ink,
    includeFontPadding: false,
  },
});
