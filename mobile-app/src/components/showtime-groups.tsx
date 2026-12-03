import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable as RNPressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import { useBranches } from '@/lib/catalog';
import { haptic } from '@/lib/haptics';
import {
  type BranchShowtimes,
  formatMarks,
  formatMnt,
  formatUbTime,
  type ShowtimeSlot,
} from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';
import { BranchPhoto } from './branch-photo';
import { Fade } from './fade';
import { FormatMark } from './format-mark';
import { Pressable } from './pressable';
import { Skeleton } from './skeleton';
import { EmptyState, ErrorState } from './state-views';
import { StatusPill } from './status-pill';

const FEW_LEFT = 10;
/** Height of the building photo that heads each branch's card. */
const PHOTO = 136;

type Props = {
  /** Branches that have shows, already ordered (see `groupByBranch`). */
  groups: BranchShowtimes[];
  /** The film's running time: each showing says when it ends (read out with the time). */
  durationMin?: number;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  onPick: (slot: ShowtimeSlot) => void;
  /** The cinema picked when the screen opens (coming from that cinema's page). */
  initialBranch?: string | null;
  /** No day of the week has any showing: say so, instead of asking for another day. */
  weekEmpty?: boolean;
};

/**
 * Showings of one day. Under the days, every cinema as a filter chip (those with nothing this day
 * dimmed, still pickable), then one card per branch: its building photo with name and address,
 * and its times in a two-column grid (format, start, seats). Also owns the loading, error and
 * empty states, which show under the filter so another cinema stays one tap away.
 */
export function ShowtimeGroups({
  groups,
  durationMin,
  loading,
  error,
  onRetry,
  onPick,
  initialBranch = null,
  weekEmpty = false,
}: Props) {
  const { t } = useI18n();
  const branches = useBranches().data ?? [];
  const [only, setOnly] = useState<string | null>(initialBranch);
  const shown = only ? groups.filter((g) => g.branch.id === only) : groups;
  const known = !loading && !error;
  return (
    <View style={styles.list}>
      {branches.length > 1 ? (
        <View style={styles.filterBlock}>
          <Text style={styles.label}>{t('showtimes.cinemas')}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterBleed}
            contentContainerStyle={styles.filter}
          >
            <Chip label={t('showtimes.all')} on={!only} onPress={() => setOnly(null)} />
            {branches.map((b) => (
              <Chip
                key={b.id}
                label={b.name}
                on={only === b.id}
                quiet={known && !groups.some((g) => g.branch.id === b.id)}
                onPress={() => setOnly(b.id)}
              />
            ))}
          </ScrollView>
          <View style={styles.divider} />
        </View>
      ) : null}
      {loading ? (
        <Skeleton height={PHOTO + 160} radius={radius.panel} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : shown.length === 0 ? (
        <EmptyState
          title={weekEmpty ? t('showtimes.emptyWeek') : t('showtimes.empty')}
          hint={weekEmpty ? t('showtimes.emptyWeekHint') : t('showtimes.emptyHint')}
        />
      ) : (
        shown.map(({ branch, showtimes }) => (
          <View key={branch.id} style={styles.card}>
            <View style={styles.photo}>
              <BranchPhoto
                branch={branch}
                style={StyleSheet.absoluteFill}
                iconSize={28}
                iconInset={56}
              />
              {/* The photo's foot melts into the card so the name reads on any building. */}
              <View style={styles.photoFade}>
                <Fade color={colors.surface} />
              </View>
              <View style={styles.head}>
                <Text style={styles.branchName} numberOfLines={1}>
                  {branch.name}
                </Text>
                <Text style={styles.branchAddr} numberOfLines={2}>
                  {branch.address}
                </Text>
              </View>
            </View>
            <View style={styles.grid}>
              {pairs(showtimes).map((row) => (
                <View key={row[0].id} style={styles.gridRow}>
                  {row.map((s) => (
                    <Slot key={s.id} slot={s} durationMin={durationMin} onPress={() => onPick(s)} />
                  ))}
                  {row.length === 1 ? <View style={styles.slotSpace} /> : null}
                </View>
              ))}
            </View>
          </View>
        ))
      )}
    </View>
  );
}

/** The times two by two, in order. */
export function pairs<T>(items: T[]): [T, ...T[]][] {
  const out: [T, ...T[]][] = [];
  for (let i = 0; i < items.length; i += 2) {
    out.push(items.slice(i, i + 2) as [T, ...T[]]);
  }
  return out;
}

function Chip({
  label,
  on,
  quiet = false,
  onPress,
}: {
  label: string;
  on: boolean;
  /** Nothing on here this day: dimmed, still pickable. */
  quiet?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.chip, on && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      {on ? <Check size={15} color={colors.onAction} strokeWidth={2.25} /> : null}
      <Text
        style={[styles.chipText, on && styles.chipTextOn, quiet && !on && styles.chipTextQuiet]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** One showing: its format marks and start time, then how many seats are left. */
export function Slot({
  slot,
  durationMin,
  onPress,
}: {
  slot: ShowtimeSlot;
  durationMin?: number;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const soldOut = slot.seatsLeft <= 0;
  const few = !soldOut && slot.seatsLeft <= FEW_LEFT;
  const start = formatUbTime(slot.startsAt);
  const end = durationMin
    ? formatUbTime(new Date(Date.parse(slot.startsAt) + durationMin * 60_000))
    : null;
  const { marks } = formatMarks(slot.format, slot.hallName);
  const seats = soldOut
    ? t('showtimes.soldOut')
    : few
      ? t('showtimes.fewLeft', { n: slot.seatsLeft })
      : t('showtimes.seatsFree', { n: slot.seatsLeft });
  const price = formatMnt(slot.priceStandard);
  return (
    <RNPressable
      style={({ pressed }) => [styles.slot, pressed && !soldOut && styles.slotPressed]}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      disabled={soldOut}
      accessibilityRole="button"
      accessibilityState={{ disabled: soldOut }}
      accessibilityLabel={[start, end && `– ${end}`, slot.hallName, seats, !soldOut && price]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.slotTop}>
        {marks.length > 0 ? (
          <>
            <View style={styles.marks}>
              {marks.map((m) => (
                <FormatMark key={m} mark={m} />
              ))}
            </View>
            <View style={styles.markRule} />
          </>
        ) : null}
        <Text style={[styles.start, soldOut && styles.startOff]}>{start}</Text>
      </View>
      {soldOut ? (
        <StatusPill tone="neutral" label={seats} style={styles.seatPill} />
      ) : few ? (
        <StatusPill tone="warning" label={seats} style={styles.seatPill} />
      ) : (
        <Text style={styles.seats} numberOfLines={1}>
          {seats}
        </Text>
      )}
    </RNPressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg },
  label: { ...type.footnote, fontSize: 13, color: colors.muted },
  filterBlock: { gap: space.sm },
  // The filter runs to the screen edges and scrolls under them; its chips start on the content line.
  filterBleed: { marginHorizontal: -space.lg, flexGrow: 0 },
  filter: { paddingHorizontal: space.lg, gap: space.sm },
  chip: {
    height: 38,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: { backgroundColor: colors.action },
  chipText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.body },
  chipTextOn: { color: colors.onAction },
  chipTextQuiet: { color: colors.hint },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.hairline,
    marginTop: space.sm,
  },
  // Shop.mn card: one borderless surface, continuous corners; the photo is its head.
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photo: { height: PHOTO, justifyContent: 'flex-end' },
  photoFade: { ...StyleSheet.absoluteFill, top: PHOTO * 0.3 },
  head: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: 2 },
  branchName: { fontFamily: fonts.medium, fontSize: 18, lineHeight: 23, color: colors.ink },
  branchAddr: { ...type.caption, color: colors.body },
  grid: { padding: space.md, paddingTop: space.sm, gap: space.sm },
  gridRow: { flexDirection: 'row', gap: space.sm },
  slotSpace: { flex: 1 },
  slot: {
    flex: 1,
    minHeight: 64,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  slotPressed: { backgroundColor: colors.hairline },
  slotTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  markRule: { width: StyleSheet.hairlineWidth, height: 16, backgroundColor: colors.muted },
  start: {
    fontFamily: fonts.medium,
    fontSize: 18,
    lineHeight: 23,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  seats: { ...type.caption, fontSize: 12, lineHeight: 16, color: colors.muted },
  startOff: { color: colors.muted },
  seatPill: { height: 20, alignSelf: 'center' },
});
