import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { brandLogo, brandSvg, type Mark } from '@/shared';
import { colors } from '@/theme/tokens';
import { fonts } from '@/theme/type';

/** Logo height by mark: the two-line Dolby marks need more room than the IMAX wordmark. */
const LOGO_HEIGHT: Partial<Record<Mark, number>> = {
  IMAX: 11,
  'DOLBY ATMOS': 11,
  'DOLBY VISION': 20,
  DOLBY: 20,
};

/**
 * A screening format: IMAX and Dolby as their real logos in the ink colour; 3D, VIP and 2D (no
 * brand) as small type marks, 3D an outline, VIP a filled tag, 2D a quiet outline.
 */
export function FormatMark({ mark }: { mark: Mark }) {
  const logo = brandLogo(mark);
  if (logo) {
    const height = LOGO_HEIGHT[mark] ?? 12;
    return (
      <SvgXml
        xml={brandSvg(logo)}
        height={height}
        width={Math.round(height * logo.ratio)}
        color={colors.ink}
        accessibilityLabel={mark}
      />
    );
  }
  const plate = mark === 'VIP' ? styles.filled : mark === '3D' ? styles.outline : styles.quiet;
  const ink = mark === '2D' ? styles.quietText : null;
  return (
    <View style={[styles.plate, plate]} accessibilityLabel={mark}>
      <Text style={[styles.text, ink]}>{mark}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 5,
    borderCurve: 'continuous',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.2,
    color: colors.ink,
  },
  filled: { backgroundColor: colors.fill },
  outline: { borderWidth: 1, borderColor: colors.ink },
  quiet: { borderWidth: 1, borderColor: colors.chipBorder },
  quietText: { color: colors.muted },
});
