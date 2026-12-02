import type { LucideIcon } from 'lucide-react-native';
import {
  ActivityIndicator,
  type StyleProp,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Pressable } from './pressable';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'destructive';
  size?: 'lg' | 'md';
  /** `pill` only for the two CTAs over key art. */
  shape?: 'card' | 'pill';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

/** The one button: 52 (lg) or 44 (md), radius 18, one disabled look. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  shape = 'card',
  icon: Icon,
  loading,
  disabled,
  style,
  accessibilityLabel,
}: Props) {
  const off = disabled || loading;
  const ink = off
    ? colors.hint
    : variant === 'primary'
      ? colors.onAction
      : variant === 'destructive'
        ? colors.danger
        : colors.ink;
  const bg = off
    ? colors.fill
    : variant === 'primary'
      ? colors.action
      : variant === 'destructive'
        ? colors.dangerFill
        : colors.fill;
  const textStyle = variant === 'primary' ? type.headline : type.bodyMedium;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={[
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        shape === 'pill' && styles.pill,
        { backgroundColor: bg },
        style,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={ink} />
        ) : (
          <>
            {Icon ? <Icon size={18} color={ink} strokeWidth={1.75} /> : null}
            <Text style={[textStyle, { color: ink }]} numberOfLines={1}>
              {label}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.card,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { height: 52, paddingHorizontal: space.xl },
  md: { height: 44, paddingHorizontal: space.xl },
  pill: { borderRadius: radius.pill },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
