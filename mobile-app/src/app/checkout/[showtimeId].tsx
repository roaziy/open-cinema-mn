import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Check, Clock, Coins, LogIn, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Poster } from '@/components/poster';
import { Pressable } from '@/components/pressable';
import { QpayLogo } from '@/components/qpay-logo';
import { SettingsRow } from '@/components/settings-list';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { StatusPill } from '@/components/status-pill';
import { type TKey, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  attemptSignature,
  getAttempt,
  getContact,
  setAttemptBooking,
  setContact,
} from '@/lib/checkout-store';
import { formatMonthDay } from '@/lib/format';
import { confirmGuestLogin } from '@/lib/guest-login';
import { haptic } from '@/lib/haptics';
import { localPhone } from '@/lib/local-phone';
import { formatPoints } from '@/lib/member';
import { createBooking, fetchQuote, newIdempotencyKey, orderKeys } from '@/lib/orders';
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
  normalizePhone,
  seatPrice,
  ubDate,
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
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const qc = useQueryClient();
  const { showtimeId } = useLocalSearchParams<{ showtimeId: string }>();
  const { user } = useAuth();
  const map = useSeatMap(showtimeId);
  const holds = useMyHolds(showtimeId);
  const focused = useIsFocused();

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

  // Contact for everyone: a signed-in customer starts from the profile, a guest from what they
  // typed earlier for this showing. Every field stays editable.
  const [contact, setContactState] = useState(() => {
    const saved = getContact();
    const profile = isGuest ? null : user;
    return {
      name: profile?.name || saved?.name || '',
      phone: (profile?.phone ? localPhone(profile.phone) : '') || saved?.phone || '',
      email: profile?.email || saved?.email || '',
    };
  });
  const [touched, setTouched] = useState({ name: false, phone: false, email: false });
  const edit = (field: keyof typeof contact) => (v: string) =>
    setContactState((c) => ({ ...c, [field]: field === 'phone' ? localPhone(v) : v }));
  useEffect(() => setContact(contact), [contact]);
  const contactName = contact.name.trim();
  const contactPhone = normalizePhone(contact.phone);
  const contactEmail = normalizeEmail(contact.email);
  const wrong = {
    name: touched.name && !contactName,
    phone: touched.phone && !contactPhone,
    email: touched.email && !contactEmail,
  };

  const login = async () => {
    if (await confirmGuestLogin(t)) router.push(`/login?showtimeId=${showtimeId}&next=checkout`);
  };

  const pay = async () => {
    if (busy || lines.length === 0 || !signature || !attempt) return;
    if (!contactName || !contactPhone || !contactEmail) {
      setTouched({ name: true, phone: true, email: true });
      haptic.error();
      showToast(t('checkout.contactCheck'), 'error');
      return;
    }
    setBusy(true);
    try {
      const booking = await createBooking({
        holdIds: live.map((h) => h.id),
        idempotencyKey: attempt.key,
        contactName,
        contactPhone,
        contactEmail,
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
          headerBlurEffect: 'systemChromeMaterialDark',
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
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.pad,
            { paddingTop: headerHeight + space.lg, paddingBottom: 120 + insets.bottom },
          ]}
        >
          <View style={styles.card}>
            <View style={styles.film}>
              <Poster uri={show.movie.posterUrl} width={64} radius={10} />
              <View style={styles.filmText}>
                <Text style={styles.filmTitle} numberOfLines={2}>
                  {show.movie.title}
                </Text>
                <Text style={styles.meta}>{show.branch.name}</Text>
                <Text style={styles.meta}>
                  {[
                    `${formatMonthDay(ubDate(show.startsAt), locale)}, ${formatUbTime(show.startsAt)}`,
                    show.hallName,
                  ].join('  ·  ')}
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

          <Text style={styles.group}>{t('checkout.contact')}</Text>
          <View style={styles.card}>
            {isGuest ? (
              // Flush with the card's edges: the row brings its own inset.
              <View style={styles.flush}>
                <SettingsRow
                  icon={LogIn}
                  label={t('checkout.login')}
                  detail={t('checkout.loginHint')}
                  onPress={login}
                />
                <View style={styles.flushRule} />
              </View>
            ) : null}
            <Field
              error={wrong.name}
              value={contact.name}
              onChangeText={edit('name')}
              onBlur={() => setTouched((x) => ({ ...x, name: contact.name.length > 0 }))}
              placeholder={t('checkout.name')}
              accessibilityLabel={t('checkout.name')}
              textContentType="name"
              autoComplete="name"
              autoCorrect={false}
              maxLength={80}
            />
            {wrong.name ? <Text style={styles.couponErr}>{t('checkout.nameInvalid')}</Text> : null}
            <Field
              prefix="+976"
              error={wrong.phone}
              value={contact.phone}
              onChangeText={edit('phone')}
              onBlur={() => setTouched((x) => ({ ...x, phone: contact.phone.length > 0 }))}
              placeholder={t('checkout.phone')}
              accessibilityLabel={t('checkout.phone')}
              keyboardType="number-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
            />
            {wrong.phone ? (
              <Text style={styles.couponErr}>{t('checkout.phoneInvalid')}</Text>
            ) : null}
            <Field
              error={wrong.email}
              value={contact.email}
              onChangeText={edit('email')}
              onBlur={() => setTouched((x) => ({ ...x, email: contact.email.length > 0 }))}
              placeholder={t('checkout.email')}
              accessibilityLabel={t('checkout.email')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
            />
            {wrong.email ? (
              <Text style={styles.couponErr}>{t('checkout.emailInvalid')}</Text>
            ) : null}
            <Text style={styles.rowHint}>{t('checkout.contactHint')}</Text>
          </View>

          <Text style={styles.group}>{t('checkout.discounts')}</Text>
          <View style={styles.card}>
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
                <Button
                  variant="secondary"
                  label={t('coupon.apply')}
                  disabled={!draft.trim()}
                  onPress={applyCoupon}
                />
              </View>
            )}
            {quoteError ? (
              <Text style={styles.couponErr}>{t(`coupon.err.${quoteError}`)}</Text>
            ) : null}
            <View style={styles.rule} />
            {isGuest ? (
              <View style={styles.flush}>
                <SettingsRow
                  icon={Coins}
                  label={t('checkout.points')}
                  detail={t('checkout.pointsGuest')}
                  onPress={login}
                />
              </View>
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
          <View style={[styles.card, styles.payRow]}>
            <View style={[styles.rowText, styles.qpay]}>
              <QpayLogo />
              <Text style={styles.rowHint}>{t('checkout.qpayHint')}</Text>
            </View>
            <Check size={20} color={colors.action} strokeWidth={2.25} />
          </View>
        </ScrollView>
      )}

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        {ready && left !== null ? (
          <StatusPill
            tone={urgent ? 'danger' : 'neutral'}
            icon={Clock}
            label={formatCountdown(left)}
            style={styles.timer}
          />
        ) : null}
        <Button
          label={
            total === 0 ? t('checkout.confirmFree') : t('checkout.pay', { total: formatMnt(total) })
          }
          loading={busy}
          disabled={!ready || quoting || left === 0}
          onPress={pay}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, justifyContent: 'center' },
  pad: { paddingHorizontal: space.lg, gap: space.md },
  timer: { alignSelf: 'center', marginBottom: space.sm },
  // One card for every block: summary, contact, discounts, payment.
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    padding: space.lg,
    gap: space.md,
  },
  payRow: { flexDirection: 'row', alignItems: 'center' },
  flush: { marginHorizontal: -space.lg, marginTop: -space.sm },
  flushRule: { height: 1, backgroundColor: colors.hairline, marginTop: space.xs },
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
  rowText: { flex: 1, gap: 1 },
  // The logo stands in for the title, so it needs room above the hint.
  qpay: { gap: space.sm, alignItems: 'flex-start' },
  rowTitle: { ...type.bodyMedium, color: colors.ink },
  rowHint: { ...type.caption, color: colors.muted },
  discount: { ...type.number, color: colors.success },
  couponRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  couponField: { flex: 1 },
  couponOn: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  couponErr: { ...type.caption, color: colors.danger },
  pointsRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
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
});
