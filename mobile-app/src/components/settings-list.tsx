import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Children, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, hairlineWidth, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Pressable } from './pressable';

export const ICON_STROKE = 1.75;

/** A titled group of rows on one rounded surface, hairline dividers between rows. */
export function SettingsSection({ title, children }: { title?: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.surface}>
        {rows.map((row, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static children, order never changes
          <View key={i}>
            {i > 0 ? <View style={styles.divider} /> : null}
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

type RowIcon = LucideIcon | ComponentType<{ size?: number; color?: string }>;

type RowProps = {
  icon: RowIcon;
  label: string;
  value?: string;
  /** A second, muted line under the label (an address); the row grows to fit it. */
  detail?: string;
  /** Something small at the end of the row instead of a value (a status pill). */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Hide the trailing chevron (a row that acts in place). */
  noChevron?: boolean;
  /** `danger` colors the label and icon red and drops the chevron. */
  tone?: 'default' | 'danger';
  /** `center` centres the label and hides the icon (iOS Settings "Sign Out"). */
  align?: 'start' | 'center';
};

/** Icon, label, optional muted value, chevron. 54 pt tall (taller with a detail line). */
export function SettingsRow({
  icon: Icon,
  label,
  value,
  detail,
  trailing,
  onPress,
  noChevron,
  tone = 'default',
  align = 'start',
}: RowProps) {
  const danger = tone === 'danger';
  const center = align === 'center';
  const body = (
    <>
      {center ? null : (
        <Icon size={20} color={danger ? colors.danger : colors.muted} strokeWidth={ICON_STROKE} />
      )}
      {detail ? (
        <View style={styles.text}>
          <Text style={styles.labelText} numberOfLines={1}>
            {label}
          </Text>
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
        </View>
      ) : (
        <Text
          style={[
            styles.label,
            danger && { color: colors.danger },
            center && { textAlign: 'center' },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      )}
      {value ? (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && !noChevron && !danger ? (
        <ChevronRight size={18} color={colors.muted} strokeWidth={ICON_STROKE} />
      ) : null}
    </>
  );
  const row = detail ? [styles.row, styles.tall] : styles.row;
  if (!onPress) return <View style={row}>{body}</View>;
  return (
    <Pressable style={row} onPress={onPress} accessibilityRole="button">
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  title: { ...type.footnote, color: colors.muted, marginLeft: space.xs },
  surface: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  divider: {
    height: hairlineWidth,
    backgroundColor: colors.hairline,
    marginLeft: space.lg + 20 + space.md,
  },
  row: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  tall: { height: 'auto', minHeight: 54, paddingVertical: space.md },
  label: { ...type.body, color: colors.ink, flex: 1 },
  text: { flex: 1, gap: 2 },
  labelText: { ...type.body, color: colors.ink },
  detail: { ...type.caption, color: colors.muted },
  value: { ...type.body, color: colors.muted, maxWidth: '50%', textAlign: 'right' },
});
