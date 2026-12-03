import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { type TKey, useI18n } from '@/i18n';
import { formatMonth, weekdayOf } from '@/lib/format';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';
import { Pressable } from './pressable';

/** Horizontal day chips (YYYY-MM-DD values) under a "Date" label; the first is "today". */
export function ShowtimeDays({
  days,
  value,
  onChange,
  open,
}: {
  days: string[];
  value: string;
  onChange: (date: string) => void;
  /** Days known to have showings: the rest are dimmed (still tappable) once any are known. */
  open?: string[];
}) {
  const { t, locale } = useI18n();
  const label = (d: string, i: number): string =>
    i === 0
      ? t('showtimes.today')
      : i === 1
        ? t('showtimes.tomorrow')
        : t(`weekday.${weekdayOf(d)}` as TKey);
  return (
    <View style={styles.block}>
      <Text style={styles.label}>{t('showtimes.date')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.days}
        style={styles.scroll}
      >
        {days.map((d, i) => {
          const on = d === value;
          const quiet = !on && !!open?.length && !open.includes(d);
          return (
            <Pressable
              key={d}
              style={[styles.day, on && styles.dayOn, quiet && styles.dayQuiet]}
              onPress={() => onChange(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.name, on && styles.sideOn]} numberOfLines={1}>
                {label(d, i)}
              </Text>
              <Text style={[styles.num, on && styles.numOn]}>{Number(d.slice(8))}</Text>
              <Text style={[styles.month, on && styles.sideOn]}>{formatMonth(d, locale)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  label: { ...type.footnote, fontSize: 13, color: colors.muted, paddingHorizontal: space.lg },
  scroll: { flexGrow: 0 },
  days: { paddingHorizontal: space.lg, gap: space.sm },
  // Shop.mn field: borderless surface, continuous 18pt corner; selected is a solid blue fill.
  day: {
    width: 76,
    height: 84,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dayOn: { backgroundColor: colors.action },
  dayQuiet: { opacity: 0.4 },
  name: { ...type.caption, fontSize: 12, lineHeight: 16, color: colors.muted },
  month: { ...type.caption, fontSize: 11, lineHeight: 14, color: colors.muted },
  sideOn: { color: colors.onActionMuted },
  num: {
    fontFamily: fonts.medium,
    fontSize: 22,
    lineHeight: 28,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  numOn: { color: colors.onAction },
});
