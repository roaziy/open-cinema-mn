import type { LucideIcon } from 'lucide-react-native';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors, hues, radius } from '@/theme/tokens';
import { type } from '@/theme/type';

type Tone = 'neutral' | 'success' | 'danger' | 'warning' | 'accent';

const TONES: Record<Tone, { fill: string; ink: string }> = {
  neutral: { fill: colors.fill, ink: colors.body },
  success: { fill: colors.successFill, ink: colors.success },
  danger: { fill: colors.dangerFill, ink: colors.danger },
  warning: { fill: 'rgba(245,197,66,0.16)', ink: hues.yellow },
  accent: { fill: colors.actionFill, ink: colors.focus },
};

/** A 24pt status chip: verified, offline, few left, used, hold timer. */
export function StatusPill({
  label,
  tone,
  icon: Icon,
  style,
}: {
  label: string;
  tone: Tone;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}) {
  const { fill, ink } = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor: fill }, style]}>
      {Icon ? <Icon size={13} color={ink} strokeWidth={2} /> : null}
      <Text style={[type.footnote, { color: ink }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    height: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    alignSelf: 'flex-start',
  },
});
