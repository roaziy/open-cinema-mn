import { Image } from 'expo-image';
import { CircleCheck, LoaderCircle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  Keyframe,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { Fade } from '@/components/fade';
import { type TKey, useI18n } from '@/i18n';
import { formatMonthDay } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import {
  type BookingView,
  formatMnt,
  formatUbTime,
  seatPrice,
  type TicketView,
  ubDate,
} from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

// Timings measured frame by frame from the reference reel.
/** "Processing" stays at least this long after mount before the paper moves. */
const HOLD_MS = 1000;
/** The paper travels its own full height, torn edge first. */
const PRINT_MS = 1600;
const PRINT_EASE = Easing.bezier(0.78, 0, 0.18, 1);
/** Paper at rest -> "Order complete". */
const SETTLE_MS = 260;
const ROLL_MS = 150;
const ROLL_EASE = Easing.bezier(0.23, 1, 0.32, 1);

const SLOT_H = 8;
/** Printer edge below the slot. */
const LIP = 10;
/** The paper comes out this far below the slot's top edge. */
const SLOT_INSET = 3;
const TOOTH_W = 6;
const TOOTH_H = 3.5;

type Stage = 'processing' | 'printing' | 'done';
const STAGE_TEXT: Record<Stage, TKey> = {
  processing: 'receipt.processing',
  printing: 'receipt.printing',
  done: 'receipt.done',
};

// Status line swap: the old line rolls up and out while the new one rises into place.
const rollIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 6 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: ROLL_EASE },
}).duration(ROLL_MS);
const rollOut = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: { opacity: 0, transform: [{ translateY: -6 }], easing: ROLL_EASE },
}).duration(ROLL_MS);

const spin = {
  animationName: { to: { transform: [{ rotate: '360deg' }] } },
  animationDuration: '1s',
  animationIterationCount: 'infinite',
  animationTimingFunction: 'linear',
} as const;

/**
 * After paying: a printer card with the order and its status, and the paper receipt (seats,
 * total, entry QR per ticket) printing out of its slot once the tickets have loaded.
 * Reduce Motion shows the printed receipt at once.
 */
export function ReceiptPrinter({
  booking,
  tickets,
}: {
  booking: BookingView;
  /** Null until every ticket of the booking has loaded. */
  tickets: TicketView[] | null;
}) {
  const { t, locale } = useI18n();
  const still = useReducedMotion();
  const [stage, setStage] = useState<Stage>('processing');
  const [paperW, setPaperW] = useState(0);
  const [held, setHeld] = useState(false);
  const progress = useSharedValue(0);
  const paperH = useSharedValue(0);
  const ready = tickets !== null;
  const show = booking.showtime;

  useEffect(() => {
    const id = setTimeout(() => setHeld(true), HOLD_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!ready || (!held && !still)) return;
    const complete = () => {
      setStage('done');
      haptic.success();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const printed = () => {
      timer = setTimeout(complete, SETTLE_MS);
    };
    if (still) {
      progress.set(1);
      timer = setTimeout(complete);
    } else {
      timer = setTimeout(() => {
        setStage('printing');
        progress.set(
          withTiming(1, { duration: PRINT_MS, easing: PRINT_EASE }, (done) => {
            if (done) scheduleOnRN(printed);
          }),
        );
      });
    }
    return () => {
      // Leaving mid-print: no late status change or haptic on another screen.
      cancelAnimation(progress);
      clearTimeout(timer);
    };
  }, [ready, held, still, progress]);

  useEffect(() => {
    if (stage === 'done') AccessibilityInfo.announceForAccessibility(t('receipt.done'));
  }, [stage, t]);

  const paperStyle = useAnimatedStyle(() => {
    const h = paperH.get();
    return { opacity: h > 0 ? 1 : 0, transform: [{ translateY: (progress.get() - 1) * h }] };
  });
  // The slot's shadow on the paper, shown once there is paper under it.
  const shadeStyle = useAnimatedStyle(() => ({ opacity: progress.get() > 0 ? 1 : 0 }));

  const seats = tickets?.map((tk) => `${tk.seat.rowLabel}${tk.seat.number}`) ?? [];
  const date = formatMonthDay(ubDate(show.startsAt), locale);
  const time = formatUbTime(show.startsAt);

  return (
    <View>
      <View style={styles.printer}>
        <View style={styles.head}>
          <View style={styles.headMain}>
            <Text style={styles.title} numberOfLines={1}>
              {show.movie.title}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {show.branch.name}
            </Text>
          </View>
          <View style={styles.headTotal}>
            <Text style={styles.sub}>{t('receipt.total')}</Text>
            <Text style={styles.amount}>{formatMnt(booking.total)}</Text>
          </View>
        </View>

        <View style={styles.status} accessibilityLiveRegion="polite">
          <View style={styles.icon}>
            {stage === 'done' ? (
              <Animated.View
                key="done"
                entering={still ? undefined : FadeIn.duration(ROLL_MS)}
                style={StyleSheet.absoluteFill}
              >
                <CircleCheck size={16} strokeWidth={2} color={colors.success} />
              </Animated.View>
            ) : (
              <Animated.View
                key="spin"
                exiting={still ? undefined : FadeOut.duration(ROLL_MS)}
                style={[StyleSheet.absoluteFill, spin]}
              >
                <LoaderCircle size={16} strokeWidth={2} color={colors.muted} />
              </Animated.View>
            )}
          </View>
          <View style={styles.statusLine}>
            <Animated.Text
              key={stage}
              entering={stage === 'processing' || still ? undefined : rollIn}
              exiting={still ? undefined : rollOut}
              style={styles.statusText}
              numberOfLines={1}
            >
              {t(STAGE_TEXT[stage])}
            </Animated.Text>
          </View>
        </View>

        <View style={styles.slot} />
      </View>

      {tickets ? (
        <View style={styles.feed}>
          <Animated.View
            style={[styles.paperWrap, paperStyle]}
            onLayout={(e) => {
              paperH.set(e.nativeEvent.layout.height);
              setPaperW(e.nativeEvent.layout.width);
            }}
            accessible
            accessibilityLabel={[
              show.movie.title,
              date,
              time,
              show.branch.name,
              show.hallName,
              `${t('ticket.seat')} ${seats.join(', ')}`,
              `${t('receipt.paid')} ${formatMnt(booking.total)}`,
            ].join(', ')}
          >
            <View style={styles.paper}>
              <Image
                source={require('../../assets/images/icon.png')}
                style={styles.logo}
                accessibilityIgnoresInvertColors
              />
              <View style={styles.rule} />

              <View style={styles.row}>
                <Text style={styles.film} numberOfLines={2}>
                  {show.movie.title}
                </Text>
                <Text style={styles.value}>{show.format}</Text>
              </View>
              <Text style={styles.muted} numberOfLines={1}>
                {show.branch.name} · {show.hallName}
              </Text>
              <View style={styles.rule} />

              {tickets.map((tk, i) => (
                <View key={tk.id} style={styles.row}>
                  <Text style={styles.muted}>
                    {t('ticket.seat')} {seats[i]}
                  </Text>
                  <Text style={styles.value}>{formatMnt(seatPrice(tk.seat.kind, show))}</Text>
                </View>
              ))}
              {booking.couponDiscount + booking.pointsUsed > 0 ? (
                <>
                  <View style={styles.row}>
                    <Text style={styles.muted}>{t('receipt.subtotal')}</Text>
                    <Text style={styles.value}>{formatMnt(booking.subtotal)}</Text>
                  </View>
                  {booking.couponDiscount > 0 ? (
                    <View style={styles.row}>
                      <Text style={styles.muted}>
                        {t('receipt.coupon')}
                        {booking.couponCode ? ` (${booking.couponCode})` : ''}
                      </Text>
                      <Text style={styles.value}>−{formatMnt(booking.couponDiscount)}</Text>
                    </View>
                  ) : null}
                  {booking.pointsUsed > 0 ? (
                    <View style={styles.row}>
                      <Text style={styles.muted}>{t('receipt.points')}</Text>
                      <Text style={styles.value}>−{formatMnt(booking.pointsUsed)}</Text>
                    </View>
                  ) : null}
                </>
              ) : null}
              <View style={[styles.row, styles.totalRow]}>
                <Text style={styles.totalLabel}>{t('receipt.paid')}</Text>
                <Text style={styles.total}>{formatMnt(booking.total)}</Text>
              </View>
              <View style={styles.rule} />

              <Line label={t('ticket.date')} value={date} />
              <Line label={t('ticket.time')} value={time} />
              <Line label={t('ticket.order', { no: '' }).trim()} value={booking.orderNo} />
              <Line
                label={t('receipt.paidWith')}
                value={booking.total === 0 ? t('receipt.paidByDiscount') : 'QPay'}
              />

              {tickets.map((tk, i) => (
                <View key={tk.id} style={styles.code}>
                  <QRCode
                    value={tk.qrToken}
                    size={132}
                    color={colors.paperInk}
                    backgroundColor={colors.paper}
                    ecl="M"
                  />
                  <Text style={styles.codeText}>
                    {seats[i]} · {t('ticket.checkCode')} {tk.checkCode}
                  </Text>
                </View>
              ))}
            </View>
            {paperW > 0 ? (
              <Svg width={paperW} height={TOOTH_H}>
                <Path d={tornEdge(paperW)} fill={colors.paper} />
              </Svg>
            ) : null}
          </Animated.View>
          <Animated.View style={[styles.shade, shadeStyle]} pointerEvents="none">
            <Fade color={colors.paperInk} to="top" strength={0.14} />
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

/** Zig-zag bottom edge, teeth pointing down. */
function tornEdge(w: number): string {
  const n = Math.max(1, Math.round(w / TOOTH_W));
  const tw = w / n;
  let d = 'M0 0';
  for (let i = 0; i < n; i++) d += ` L${(i + 0.5) * tw} ${TOOTH_H} L${(i + 1) * tw} 0`;
  return `${d} Z`;
}

const PAPER_SIDE = '13.5%';

const styles = StyleSheet.create({
  printer: {
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.lg + SLOT_H + LIP,
    gap: space.md,
  },
  head: { flexDirection: 'row', gap: space.md },
  headMain: { flex: 1, gap: 2 },
  headTotal: { alignItems: 'flex-end', gap: 2 },
  title: { ...type.bodyMedium, color: colors.ink },
  sub: { ...type.caption, color: colors.muted },
  amount: { ...type.number, fontFamily: fonts.medium, color: colors.ink },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { width: 16, height: 16 },
  statusLine: { flex: 1, height: type.caption.lineHeight },
  statusText: { ...type.caption, color: colors.body, position: 'absolute', left: 0, right: 0 },
  slot: {
    position: 'absolute',
    left: '9%',
    right: '9%',
    bottom: LIP,
    height: SLOT_H,
    borderRadius: SLOT_H / 2,
    backgroundColor: colors.canvas,
  },
  // Clips the paper at the slot; the bottom padding keeps its shadow.
  feed: {
    marginTop: -(LIP + SLOT_H - SLOT_INSET),
    paddingBottom: space.xxl,
    overflow: 'hidden',
  },
  paperWrap: { marginHorizontal: PAPER_SIDE },
  paper: {
    backgroundColor: colors.paper,
    paddingHorizontal: space.lg + 2,
    paddingTop: space.xl,
    paddingBottom: space.xl,
    boxShadow: '0 8px 18px rgba(0,0,0,0.35)',
  },
  shade: { position: 'absolute', top: 0, left: PAPER_SIDE, right: PAPER_SIDE, height: 10 },
  logo: { borderCurve: 'continuous', width: 34, height: 34, borderRadius: 9, alignSelf: 'center' },
  rule: {
    marginVertical: space.md + 2,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.paperRule,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: space.md,
    minHeight: 20,
  },
  film: { ...type.bodyMedium, color: colors.paperInk, flex: 1 },
  muted: { ...type.caption, color: colors.paperMuted },
  value: { ...type.caption, color: colors.paperInk, fontVariant: ['tabular-nums'] },
  totalRow: { marginTop: space.sm },
  totalLabel: { ...type.bodyMedium, color: colors.paperInk },
  total: {
    ...type.number,
    fontFamily: fonts.medium,
    fontSize: 20,
    lineHeight: 26,
    color: colors.paperInk,
  },
  code: { alignItems: 'center', gap: space.xs, marginTop: space.xl },
  codeText: { ...type.footnote, color: colors.paperMuted, fontVariant: ['tabular-nums'] },
});
