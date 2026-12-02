import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useIsFocused, useLocalSearchParams, usePathname } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Clock, Mail, QrCode, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Field } from '@/components/field';
import { Poster } from '@/components/poster';
import { Pressable } from '@/components/pressable';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { type TKey, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { updateUser, useAuth } from '@/lib/auth';
import {
  attemptSignature,
  getAttempt,
  getContactEmail,
  setAttemptBooking,
} from '@/lib/checkout-store';
import { haptic } from '@/lib/haptics';
import { formatPoints } from '@/lib/member';
import { createBooking, fetchQuote, newIdempotencyKey, orderKeys } from '@/lib/orders';
import { pushEmailRequired } from '@/lib/purchase-flow';
import { queryKeys } from '@/lib/queries';
import {
  formatCountdown,
  liveHolds,
  seatLabel,
  useCountdown,
  useMyHolds,
  useSeatMap,
} from '@/lib/seats';
import { showToast } from '@/lib/toast';
import {
  type BookingView,
  CouponCodeSchema,
  type CouponError,
  formatMnt,
  formatUbTime,
  normalizeEmail,
  seatPrice,
} from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

function errorKey(e: unknown): TKey {
  if (e instanceof ApiError) {
    if (e.code === 'holds_unavailable') return 'checkout.err.holds_unavailable';
    if (e.code === 'seat_taken') return 'checkout.err.seat_taken';
    if (e.code === 'showtime_closed') return 'checkout.err.showtime_closed';
  }
  return 'checkout.err.generic';
}

const COUPON_ERRORS = [
  'coupon_not_found',
  'coupon_disabled',
  'coupon_expired',
  'coupon_used_up',
  'coupon_already_used',
  'coupon_login_required',
] as const satisfies readonly CouponError[];
const isCouponError = (c: string): c is CouponError =>
  (COUPON_ERRORS as readonly string[]).includes(c);

export default function CheckoutScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const qc = useQueryClient();
  const { showtimeId } = useLocalSearchParams<{ showtimeId: string }>();
  const { user } = useAuth();
  const map = useSeatMap(showtimeId);
  const holds = useMyHolds(showtimeId);
  const focused = useIsFocused();
  const pathname = usePathname();

  const live = useMemo(() => liveHolds(holds.data), [holds.data]);
  // Server expiry of the earliest hold, not a local 10-minute timer.
  const earliest = useMemo(() => live.map((h) => h.expiresAt).sort()[0] ?? null, [live]);

  // Once the order exists the holds turn into it, so "no holds" is then expected.
  const submitted = useRef(false);
  const leaving = useRef(false);
  const [busy, setBusy] = useState(false);

  const backToSeats = useCallback(
    (message: string) => {
      if (leaving.current || submitted.current) return;
      leaving.current = true;
      showToast(message, 'error', 5000);
      router.dismissTo(`/showtime/${showtimeId}`);
    },
    [showtimeId],
  );

  // The earliest hold running out ends this order, but later ones may still be live.
  const left = useCountdown(
    earliest,
    useCallback(() => backToSeats(t('checkout.holdExpired')), [backToSeats, t]),
  );

  // Same holds, same attempt: a booking already made for them is replayed, not rebuilt.
  const signature = useMemo(
    () =>
      live.length > 0
        ? attemptSignature(
            showtimeId,
            live.map((h) => h.id),
          )
        : null,
    [live, showtimeId],
  );
  const attempt = signature ? getAttempt(signature, newIdempotencyKey) : null;
  // The server knows which holds are already inside an unpaid order (also after a restart).
  const isPending = (id: string) => {
    const status = qc.getQueryData<BookingView>(orderKeys.booking(id))?.status;
    return !status || status === 'pending';
  };
  const serverBooking = live.find((h) => h.bookingId && isPending(h.bookingId))?.bookingId ?? null;
  // A local attempt only counts while its order is still pending (a cancelled one is not paid for).
  const attemptId = attempt?.bookingId ?? null;
  const existingBooking = serverBooking ?? (attemptId && isPending(attemptId) ? attemptId : null);
  useEffect(() => {
    if (existingBooking && !submitted.current) {
      submitted.current = true;
      if (serverBooking) showToast(t('checkout.pendingOrder'), 'error', 5000);
      router.replace(`/pay/${existingBooking}`);
    }
  }, [existingBooking, serverBooking, t]);
  // Deep link or back-navigation with nothing held: never render an order out of thin air.
  const noSeats = holds.data !== undefined && !holds.isPlaceholderData && live.length === 0;
  useEffect(() => {
    if (noSeats && focused) backToSeats(t('checkout.noSeats'));
  }, [noSeats, focused, backToSeats, t]);

  const show = map.data?.showtime;
  const seatsById = useMemo(() => new Map((map.data?.seats ?? []).map((s) => [s.id, s])), [map]);
  const lines = useMemo(
    () =>
      live.flatMap((h) => {
        const seat = seatsById.get(h.seatId);
        return seat && show ? [{ seat, price: seatPrice(seat.kind, show) }] : [];
      }),
    [live, seatsById, show],
  );
  const localTotal = lines.reduce((sum, l) => sum + l.price, 0);

  const isGuest = !user || user.role === 'guest';

  // Coupon and points: the server prices them; a failed quote just means no discounts.
  const [draft, setDraft] = useState('');
  const [applied, setApplied] = useState<string | null>(null);
  const [usePoints, setUsePoints] = useState(false);
  const [couponError, setCouponError] = useState<CouponError | null>(null);
  const holdIds = useMemo(() => live.map((h) => h.id).sort(), [live]);
  const quote = useQuery({
    queryKey: ['quote', showtimeId, user?.id ?? null, holdIds, applied, usePoints],
    queryFn: () =>
      fetchQuote({
        holdIds,
        ...(applied ? { couponCode: applied } : {}),
        ...(usePoints ? { usePoints: true } : {}),
      }),
    enabled: holdIds.length > 0 && !existingBooking,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
  });
  const q = quote.data;
  const quoteCoupon = q?.coupon ?? null;
  const quoteError = couponError ?? q?.couponError ?? null;
  const pointsUsed = q?.points?.used ?? 0;
  const total = q?.total ?? localTotal;
  const quoting = quote.isFetching && quote.isPlaceholderData;

  const applyCoupon = () => {
    const code = CouponCodeSchema.safeParse(draft);
    setCouponError(null);
    if (isGuest) setCouponError('coupon_login_required');
    else if (!code.success) setCouponError('coupon_not_found');
    else setApplied(code.data);
  };
  const removeCoupon = () => {
    setApplied(null);
    setDraft('');
    setCouponError(null);
  };

  const guestEmail = getContactEmail(showtimeId);
  const receipt = isGuest ? guestEmail : user.email;

  const pay = async () => {
    if (busy || lines.length === 0 || !signature || !attempt) return;
    setBusy(true);
    try {
      const contact = isGuest ? normalizeEmail(guestEmail ?? '') : null;
      const booking = await createBooking({
        holdIds: live.map((h) => h.id),
        idempotencyKey: attempt.key,
        ...(contact ? { contactEmail: contact } : {}),
        ...(quoteCoupon ? { couponCode: quoteCoupon.code } : {}),
        ...(pointsUsed > 0 ? { usePoints: true } : {}),
      });
      submitted.current = true;
      setAttemptBooking(signature, booking.id);
      qc.setQueryData(orderKeys.booking(booking.id), booking);
      qc.invalidateQueries({ queryKey: ['holds', showtimeId] });
      router.replace(`/pay/${booking.id}`);
    } catch (e) {
      haptic.error();
      if (e instanceof ApiError && e.code === 'email_required') {
        // The server's word wins over the stored profile: mark it unverified and open the modal.
        if (user) void updateUser({ ...user, emailVerified: false });
        // EmailGate copies `/me` over the profile: refresh it so a stale copy does not undo this.
        void qc.invalidateQueries({ queryKey: queryKeys.me });
        pushEmailRequired(() => router.push('/email-required'), {
          navReady: true,
          missing: true,
          pathname,
        });
        return;
      }
      if (e instanceof ApiError && e.status === 409 && isCouponError(e.code)) {
        // The code stopped working since the quote: drop it, refresh the price, stay here.
        setApplied(null);
        setCouponError(e.code);
        qc.invalidateQueries({ queryKey: ['quote', showtimeId] });
        return;
      }
      const key = errorKey(e);
      if (key === 'checkout.err.holds_unavailable' || key === 'checkout.err.seat_taken') {
        qc.invalidateQueries({ queryKey: ['holds', showtimeId] });
        qc.invalidateQueries({ queryKey: ['seatmap', showtimeId] });
        backToSeats(t(key));
      } else {
        showToast(t(key), 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const ready = !!show && lines.length > 0;
  const urgent = left !== null && left <= 60;

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('checkout.title'),
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: colors.ink,
          headerTransparent: true,
        }}
      />
      {map.isError && !map.data ? (
        <View style={[styles.center, { paddingTop: headerHeight }]}>
          <ErrorState error={map.error} onRetry={() => map.refetch()} />
        </View>
      ) : !ready ? (
        <View style={[styles.pad, { paddingTop: headerHeight + space.lg }]}>
          <Skeleton height={150} radius={radius.card} />
          <Skeleton height={90} radius={radius.card} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.pad,
            { paddingTop: headerHeight + space.lg, paddingBottom: 120 + insets.bottom },
          ]}
        >
          {left !== null ? (
            <View style={[styles.timer, urgent && styles.timerUrgent]}>
              <Clock size={15} strokeWidth={2} color={urgent ? colors.danger : colors.body} />
              <Text style={[styles.timerText, urgent && { color: colors.danger }]}>
                {t('checkout.holdLeft', { time: formatCountdown(left) })}
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.film}>
              <Poster uri={show.movie.posterUrl} width={64} radius={10} />
              <View style={styles.filmText}>
                <Text style={styles.filmTitle} numberOfLines={2}>
                  {show.movie.title}
                </Text>
                <Text style={styles.meta}>{show.branch.name}</Text>
                <Text style={styles.meta}>
                  {[show.hallName, formatUbTime(show.startsAt), show.format].join('  ·  ')}
                </Text>
              </View>
            </View>
            <View style={styles.rule} />
            <Text style={styles.section}>{t('checkout.seats')}</Text>
            {lines.map((l) => (
              <View key={l.seat.id} style={styles.line}>
                <Text style={styles.lineSeat}>{seatLabel(l.seat)}</Text>
                <Text style={styles.lineKind}>
                  {l.seat.kind === 'premium' ? t('seats.premium') : t('seats.standard')}
                </Text>
                <Text style={styles.linePrice}>{formatMnt(l.price)}</Text>
              </View>
            ))}
            <View style={styles.rule} />
            {quoteCoupon || pointsUsed > 0 ? (
              <>
                <View style={styles.line}>
                  <Text style={styles.lineKind}>{t('checkout.subtotal')}</Text>
                  <Text style={styles.linePrice}>{formatMnt(q?.subtotal ?? localTotal)}</Text>
                </View>
                {quoteCoupon ? (
                  <View style={styles.line}>
                    <Text style={styles.lineKind}>
                      {t('checkout.couponLine', { code: quoteCoupon.code })}
                    </Text>
                    <Text style={styles.discount}>−{formatMnt(quoteCoupon.discount)}</Text>
                  </View>
                ) : null}
                {pointsUsed > 0 ? (
                  <View style={styles.line}>
                    <Text style={styles.lineKind}>{t('checkout.pointsLine')}</Text>
                    <Text style={styles.discount}>−{formatMnt(pointsUsed)}</Text>
                  </View>
                ) : null}
                <View style={styles.rule} />
              </>
            ) : null}
            <View style={styles.line}>
              <Text style={styles.totalLabel}>{t('checkout.total')}</Text>
              <Text style={styles.total}>{formatMnt(total)}</Text>
            </View>
          </View>

          <Text style={styles.group}>{t('checkout.discounts')}</Text>
          <View style={styles.discountCard}>
            {quoteCoupon ? (
              <View style={styles.couponOn}>
                <Text style={[styles.rowTitle, styles.rowText]} numberOfLines={1}>
                  {quoteCoupon.code}
                </Text>
                <Text style={styles.discount}>−{formatMnt(quoteCoupon.discount)}</Text>
                <Pressable
                  onPress={removeCoupon}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('coupon.remove')}
                >
                  <X size={18} color={colors.muted} strokeWidth={2} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.couponRow}>
                <Field
                  onCanvas
                  containerStyle={styles.couponField}
                  error={quoteError !== null}
                  value={draft}
                  onChangeText={(v) => {
                    setDraft(v.toUpperCase());
                    setCouponError(null);
                    setApplied(null);
                  }}
                  placeholder={t('coupon.placeholder')}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={applyCoupon}
                  accessibilityLabel={t('coupon.placeholder')}
                />
                <Pressable
                  style={[styles.applyBtn, !draft.trim() && styles.disabled]}
                  disabled={!draft.trim()}
                  onPress={applyCoupon}
                  accessibilityRole="button"
                  accessibilityLabel={t('coupon.apply')}
                >
                  <Text style={styles.applyText}>{t('coupon.apply')}</Text>
                </Pressable>
              </View>
            )}
            {quoteError ? (
              <Text style={styles.couponErr}>{t(`coupon.err.${quoteError}`)}</Text>
            ) : null}
            <View style={styles.rule} />
            {isGuest ? (
              <Text style={styles.rowHint}>{t('checkout.pointsGuest')}</Text>
            ) : q?.points ? (
              <View style={styles.pointsRow}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{t('checkout.points')}</Text>
                  <Text style={styles.rowHint}>
                    {t('checkout.pointsInfo', {
                      balance: formatPoints(q.points.balance),
                      max: formatPoints(Math.min(q.points.available, q.points.cap)),
                    })}
                  </Text>
                  <Text style={styles.rowHint}>{t('checkout.pointsRule')}</Text>
                </View>
                <Switch
                  value={usePoints}
                  onValueChange={(v) => {
                    haptic.select();
                    setUsePoints(v);
                  }}
                  disabled={Math.min(q.points.available, q.points.cap) === 0}
                  trackColor={{ false: colors.track, true: colors.action }}
                  accessibilityLabel={t('checkout.points')}
                />
              </View>
            ) : null}
          </View>

          <Text style={styles.group}>{t('checkout.method')}</Text>
          <View style={styles.row}>
            <QrCode size={22} color={colors.muted} strokeWidth={1.75} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{t('checkout.qpay')}</Text>
              <Text style={styles.rowHint}>{t('checkout.qpayHint')}</Text>
            </View>
            <View style={styles.radio}>
              <View style={styles.radioDot} />
            </View>
          </View>

          <View style={styles.row}>
            <Mail size={22} color={colors.muted} strokeWidth={1.75} />
            <View style={styles.rowText}>
              <Text style={styles.rowHint}>{t('checkout.receipt')}</Text>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {receipt ?? t('checkout.receiptNone')}
              </Text>
            </View>
            {!receipt ? (
              <Pressable
                onPress={() => router.dismissTo('/(tabs)/profile')}
                accessibilityRole="link"
              >
                <Text style={styles.link}>{t('checkout.receiptAdd')}</Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.testNote}>{t('checkout.testMode')}</Text>
        </ScrollView>
      )}

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <Pressable
          style={[styles.cta, (!ready || busy || quoting || left === 0) && styles.disabled]}
          disabled={!ready || busy || quoting || left === 0}
          onPress={pay}
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready || busy || quoting || left === 0, busy }}
        >
          {busy ? (
            <ActivityIndicator color={colors.onAction} />
          ) : (
            <Text style={styles.ctaText}>
              {total === 0
                ? t('checkout.confirmFree')
                : t('checkout.pay', { total: formatMnt(total) })}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, justifyContent: 'center' },
  pad: { paddingHorizontal: space.lg, gap: space.md },
  timer: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  timerUrgent: { backgroundColor: colors.dangerFill },
  timerText: { ...type.footnote, color: colors.body, fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: colors.raised,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.sm,
  },
  film: { flexDirection: 'row', gap: space.md },
  filmText: { flex: 1, gap: 3, justifyContent: 'center' },
  filmTitle: { ...type.headline, color: colors.ink },
  meta: { ...type.caption, color: colors.body },
  rule: { height: 1, backgroundColor: colors.hairline, marginVertical: space.xs },
  section: { ...type.footnote, color: colors.muted },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineSeat: { ...type.number, color: colors.ink, width: 52 },
  lineKind: { ...type.caption, color: colors.muted, flex: 1 },
  linePrice: { ...type.number, color: colors.ink },
  totalLabel: { ...type.bodyMedium, color: colors.body, flex: 1 },
  total: { ...type.number, fontSize: 20, lineHeight: 26, color: colors.ink },
  group: { ...type.footnote, color: colors.muted, marginTop: space.sm, marginLeft: space.xs },
  row: {
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.panel,
    backgroundColor: colors.raised,
  },
  rowText: { flex: 1, gap: 1 },
  rowTitle: { ...type.bodyMedium, color: colors.ink },
  rowHint: { ...type.caption, color: colors.muted },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.action },
  discount: { ...type.number, color: colors.success },
  discountCard: {
    borderCurve: 'continuous',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.panel,
    backgroundColor: colors.raised,
  },
  couponRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  couponField: { flex: 1 },
  applyBtn: {
    height: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.card,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { ...type.bodyMedium, color: colors.onAction },
  couponOn: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  couponErr: { ...type.caption, color: colors.danger },
  pointsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  link: { ...type.bodyMedium, color: colors.action },
  testNote: { ...type.caption, color: colors.muted, textAlign: 'center', marginTop: space.sm },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  cta: {
    height: 52,
    borderRadius: radius.card,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { ...type.headline, color: colors.onAction },
  disabled: { opacity: 0.4 },
});
