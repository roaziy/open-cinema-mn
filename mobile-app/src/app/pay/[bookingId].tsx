import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import * as WebBrowser from 'expo-web-browser';
import { FlaskConical } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '@/components/pressable';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { type TKey, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { clearAttempts } from '@/lib/checkout-store';
import { haptic } from '@/lib/haptics';
import { cancelBooking, mockFail, mockPay, orderKeys, useBooking } from '@/lib/orders';
import { formatCountdown, useCountdown } from '@/lib/seats';
import { showToast } from '@/lib/toast';
import { formatMnt, type Hold } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

/** Static list for the mock screen; a real provider returns its own deep links. */
const BANKS = [
  ['khan', 'bank.khan'],
  ['golomt', 'bank.golomt'],
  ['tdb', 'bank.tdb'],
  ['state', 'bank.state'],
  ['capitron', 'bank.capitron'],
  ['xac', 'bank.xac'],
  ['m', 'bank.m'],
  ['arig', 'bank.arig'],
  ['chinggis', 'bank.chinggis'],
  ['bogd', 'bank.bogd'],
  ['trans', 'bank.trans'],
  ['nib', 'bank.nib'],
] as const satisfies readonly (readonly [string, TKey])[];

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function PayLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.payLine}>
      <Text style={styles.payLineText}>{label}</Text>
      <Text style={styles.payLineText}>{value}</Text>
    </View>
  );
}

export default function PayScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const qc = useQueryClient();
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const booking = useBooking(bookingId);
  const data = booking.data;
  const [paying, setPaying] = useState(false);
  const [changing, setChanging] = useState(false);
  const moved = useRef(false);

  const left = useCountdown(data?.status === 'pending' ? data.expiresAt : null);

  // Byl: its QPay page (QR and bank-app buttons) opens in an in-app Safari sheet; the poll
  // sees the payment, closes the sheet and moves on. The page follows the app's dark theme.
  const payLink =
    data?.invoice?.provider === 'byl' && data.invoice.deeplinks[0]
      ? `${data.invoice.deeplinks[0].url}${data.invoice.deeplinks[0].url.includes('?') ? '&' : '?'}theme=dark`
      : undefined;
  // The test screen (QR, "mark paid") only for the mock provider, by name: a paid booking carries
  // no invoice at all, and reading "no Byl link" as "mock" flashed the test screen after a real
  // payment while the tickets were on their way.
  const mock = data?.invoice?.provider === 'mock';
  const sheetOpen = useRef(false);
  const refetch = booking.refetch;
  const openPay = useCallback(async () => {
    if (!payLink || sheetOpen.current) return;
    sheetOpen.current = true;
    try {
      await WebBrowser.openBrowserAsync(payLink, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        dismissButtonStyle: 'close',
        controlsColor: colors.action,
      });
    } catch {
      haptic.error();
      showToast(t('pay.openFailed'), 'error');
    } finally {
      sheetOpen.current = false;
      void refetch();
    }
  }, [payLink, refetch, t]);

  // Straight from checkout into the payment sheet, once per visit.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!payLink || data?.status !== 'pending' || autoOpened.current) return;
    autoOpened.current = true;
    void openPay();
  }, [payLink, data?.status, openPay]);

  useEffect(() => {
    if (!data || moved.current) return;
    // Paid, expired or failed while the sheet is up: close it so this screen shows the outcome.
    if (data.status !== 'pending' && sheetOpen.current) void WebBrowser.dismissBrowser();
    if (data.status === 'paid' && data.ticketIds[0]) {
      moved.current = true;
      // The success haptic fires on the ticket screen, when the receipt reads "Order complete".
      router.replace(`/ticket/${data.ticketIds[0]}?booking=${data.id}`);
    }
  }, [data]);

  const markPaid = async () => {
    if (paying) return;
    setPaying(true);
    try {
      qc.setQueryData(orderKeys.booking(bookingId), await mockPay(bookingId));
    } catch (e) {
      if (e instanceof ApiError && e.code === 'booking_not_pending') {
        // Paid or closed in the meantime: show whatever the booking is now.
        booking.refetch();
      } else {
        haptic.error();
        showToast(t('pay.markFailed'), 'error');
      }
    } finally {
      setPaying(false);
    }
  };

  // Give the order up: the seats stay held, and the next order starts with a fresh key.
  const change = async () => {
    if (!data || changing || paying) return;
    setChanging(true);
    try {
      const cancelled = await cancelBooking(bookingId);
      // A poll already in flight must not write `pending` back over the cancelled order.
      await qc.cancelQueries({ queryKey: orderKeys.booking(bookingId) });
      qc.setQueryData(orderKeys.booking(bookingId), cancelled);
      clearAttempts(data.showtime.id, bookingId);
      // The cached holds still point at the order: detach them now, or checkout sends us back here.
      const holdsKey = ['holds', data.showtime.id];
      qc.setQueriesData<Hold[]>({ queryKey: holdsKey }, (cur) =>
        cur?.map((h) => (h.bookingId === bookingId ? { ...h, bookingId: null } : h)),
      );
      await qc.invalidateQueries({ queryKey: holdsKey });
      moved.current = true;
      router.replace(`/checkout/${data.showtime.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'booking_not_pending') booking.refetch();
      else {
        haptic.error();
        showToast(t('pay.changeFailed'), 'error');
      }
    } finally {
      setChanging(false);
    }
  };

  const markFailed = async () => {
    if (paying || changing) return;
    setPaying(true);
    try {
      qc.setQueryData(orderKeys.booking(bookingId), await mockFail(bookingId));
    } catch {
      booking.refetch();
    } finally {
      setPaying(false);
    }
  };

  const dead = data && data.status !== 'pending' && data.status !== 'paid';

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('pay.title'),
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: colors.ink,
          headerTransparent: true,
        }}
      />
      {booking.isError && !data ? (
        <View style={[styles.center, { paddingTop: headerHeight }]}>
          <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
        </View>
      ) : !data ? (
        <View style={[styles.pad, { paddingTop: headerHeight + space.lg }]}>
          <Skeleton height={300} radius={radius.card} />
        </View>
      ) : data.status === 'paid' ? (
        <View style={[styles.center, styles.pad, { paddingTop: headerHeight }]}>
          <ActivityIndicator color={colors.ink} />
          <Text style={styles.deadTitle}>{t('pay.confirmed')}</Text>
        </View>
      ) : dead ? (
        <View style={[styles.center, styles.pad, { paddingTop: headerHeight }]}>
          <Text style={styles.deadTitle}>
            {t(
              data.status === 'failed'
                ? 'pay.failed'
                : data.status === 'cancelled'
                  ? 'pay.cancelled'
                  : 'pay.expired',
            )}
          </Text>
          {data.seatsLost ? <Text style={styles.sub}>{t('pay.seatsLost')}</Text> : null}
          <Pressable
            style={styles.secondary}
            onPress={() => router.dismissTo(`/showtime/${data.showtime.id}`)}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>{t('pay.back')}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.pad,
            { paddingTop: headerHeight + space.lg, paddingBottom: 190 + insets.bottom },
          ]}
        >
          {mock ? (
            <View style={styles.testBadge}>
              <FlaskConical size={16} strokeWidth={1.75} color={colors.warning} />
              <Text style={styles.testBadgeText}>{t('pay.test')}</Text>
            </View>
          ) : null}

          <View style={styles.panel}>
            <View style={styles.qrCard}>
              {mock ? (
                <>
                  <Text style={styles.qrHint}>{t('pay.scan')}</Text>
                  <View
                    style={styles.qr}
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel={t('pay.scan')}
                  >
                    <QRCode
                      value={data.invoice?.qrText ?? data.id}
                      size={200}
                      color={colors.paperInk}
                      backgroundColor={colors.paper}
                      ecl="M"
                    />
                  </View>
                </>
              ) : null}
              {data.couponDiscount + data.pointsUsed > 0 ? (
                <View style={styles.breakdown}>
                  <PayLine label={t('receipt.subtotal')} value={formatMnt(data.subtotal)} />
                  {data.couponDiscount > 0 ? (
                    <PayLine
                      label={`${t('receipt.coupon')}${data.couponCode ? ` (${data.couponCode})` : ''}`}
                      value={`−${formatMnt(data.couponDiscount)}`}
                    />
                  ) : null}
                  {data.pointsUsed > 0 ? (
                    <PayLine label={t('receipt.points')} value={`−${formatMnt(data.pointsUsed)}`} />
                  ) : null}
                </View>
              ) : null}
              <Text style={styles.amount}>{formatMnt(data.total)}</Text>
              <View style={styles.waiting}>
                <ActivityIndicator size="small" color={colors.paperMuted} />
                <Text style={styles.waitingText}>
                  {left !== null
                    ? t('pay.left', { time: formatCountdown(left) })
                    : t('pay.waiting')}
                </Text>
              </View>
            </View>
          </View>

          {payLink ? (
            <Text style={styles.sub}>{t('pay.bylHint')}</Text>
          ) : mock ? (
            <>
              {/* A plain list of supported banks, not buttons: nothing here is tappable in the mock. */}
              <Text style={styles.group}>{t('pay.banks')}</Text>
              <View style={styles.grid}>
                {BANKS.map(([id, key]) => (
                  <View key={id} style={styles.bank} accessible accessibilityLabel={t(key)}>
                    <View style={styles.bankTile}>
                      <Text style={styles.bankInitials}>{initials(t(key))}</Text>
                    </View>
                    <Text style={styles.bankName} numberOfLines={2}>
                      {t(key)}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}

      {data?.status === 'pending' && (payLink || mock) ? (
        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          {mock ? <Text style={styles.barHint}>{t('pay.testHint')}</Text> : null}
          <Pressable
            style={[styles.cta, (paying || changing) && styles.disabled]}
            disabled={paying || changing}
            onPress={payLink ? openPay : markPaid}
            accessibilityRole="button"
            accessibilityState={{ busy: paying, disabled: paying }}
          >
            {paying ? (
              <ActivityIndicator color={colors.onAction} />
            ) : (
              <Text style={styles.ctaText}>{t(payLink ? 'pay.open' : 'pay.markPaid')}</Text>
            )}
          </Pressable>
          <View style={styles.links}>
            <Pressable
              disabled={paying || changing}
              onPress={change}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ busy: changing, disabled: paying || changing }}
            >
              <Text style={styles.linkText}>{t('pay.change')}</Text>
            </Pressable>
            {mock ? (
              <Pressable
                disabled={paying || changing}
                onPress={markFailed}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityState={{ disabled: paying || changing }}
              >
                <Text style={styles.linkText}>{t('pay.mockFail')}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.md },
  pad: { paddingHorizontal: space.lg, gap: space.md },
  testBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    borderWidth: 1,
    borderColor: colors.warningTint,
  },
  testBadgeText: { ...type.footnote, color: colors.warning },
  panel: {
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    borderRadius: radius.panel,
    padding: space.sm,
  },
  qrCard: {
    backgroundColor: colors.paper,
    borderRadius: radius.panel - space.sm,
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
  },
  qrHint: { ...type.bodyMedium, color: colors.paperMuted },
  qr: { padding: space.xs },
  amount: { ...type.number, fontSize: 26, lineHeight: 32, color: colors.paperInk },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  waitingText: { ...type.caption, color: colors.paperMuted, fontVariant: ['tabular-nums'] },
  group: { ...type.footnote, color: colors.muted, marginTop: space.sm, marginLeft: space.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  bank: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  bankTile: {
    borderCurve: 'continuous',
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  bankInitials: { ...type.bodyMedium, color: colors.muted },
  bankName: { ...type.footnote, color: colors.muted, textAlign: 'center' },
  deadTitle: { ...type.title, color: colors.ink, textAlign: 'center' },
  sub: { ...type.body, color: colors.muted, textAlign: 'center' },
  secondary: {
    borderCurve: 'continuous',
    marginTop: space.md,
    height: 50,
    paddingHorizontal: space.xxl,
    borderRadius: radius.card,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { ...type.headline, color: colors.ink },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  breakdown: { alignSelf: 'stretch', gap: 2 },
  payLine: { flexDirection: 'row', justifyContent: 'space-between' },
  payLineText: { ...type.caption, color: colors.paperMuted, fontVariant: ['tabular-nums'] },
  links: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: space.xs },
  linkText: { ...type.bodyMedium, color: colors.muted },
  barHint: { ...type.caption, color: colors.muted, textAlign: 'center' },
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
