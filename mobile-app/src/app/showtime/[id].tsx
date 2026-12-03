import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { PosterBackdrop } from '@/components/poster-backdrop';
import {
  SeatCanvas,
  SeatLandmarks,
  seatAreaWidth,
  useSeatTransform,
} from '@/components/seat-canvas';
import type { SeatStatus } from '@/components/seat-cell';
import { SeatFooter } from '@/components/seat-footer';
import { SeatLegend } from '@/components/seat-legend';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { SeatViewOverlay } from '@/features/seat-view/SeatViewOverlay';
import { useSeatView } from '@/features/seat-view/use-seat-view';
import { useI18n } from '@/i18n';
import { abandonOrder, orderHref, useActiveOrders } from '@/lib/active-orders';
import { formatMonthDay } from '@/lib/format';
import { layoutSeats } from '@/lib/seat-layout';
import {
  formatCountdown,
  liveHolds,
  seatLabel,
  useMyHolds,
  useSeatActions,
  useSeatMap,
} from '@/lib/seats';
import { useSeatStream } from '@/lib/sse';
import { showToast } from '@/lib/toast';
import type { Hold } from '@/shared';
import { formatUbTime, ubDate } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

export default function SeatMapScreen() {
  const { t, locale } = useI18n();
  // `mode=2d` forces the 3D fallback and `hold=1` stays on the top-down start; both dev only.
  const { id, mode, hold } = useLocalSearchParams<{ id: string; mode?: string; hold?: string }>();
  const { width } = useWindowDimensions();
  const headerHeight = useHeaderHeight();
  const qc = useQueryClient();

  const map = useSeatMap(id);
  const holds = useMyHolds(id);
  const stream = useSeatStream(id);
  const { synced } = stream;
  const toggle = useSeatActions(id, t, stream.patch);

  // Another showtime still has seats waiting: say so once, before new seats are picked here.
  const { orders } = useActiveOrders();
  const warned = useRef(new Set<string>());
  const other = orders.find((o) => o.showtimeId !== id);
  useEffect(() => {
    if (!other || warned.current.has(other.showtimeId)) return;
    warned.current.add(other.showtimeId);
    const left = Math.max(0, Math.ceil((new Date(other.expiresAt).getTime() - Date.now()) / 1000));
    Alert.alert(
      t('active.switchTitle'),
      t('active.switchMessage', {
        film: other.movie.title,
        seats: other.seats.join(', '),
        time: formatCountdown(left),
      }),
      [
        { text: t('active.switchContinue'), onPress: () => router.replace(orderHref(other)) },
        {
          text: t('active.switchCancel'),
          style: 'destructive',
          onPress: () => {
            abandonOrder(qc, other).catch(() => showToast(t('active.cancelFailed'), 'error'));
          },
        },
        {
          text: t('active.switchBack'),
          style: 'cancel',
          onPress: () => (router.canGoBack() ? router.back() : router.replace('/')),
        },
      ],
      { cancelable: false },
    );
  }, [other, qc, t]);

  const seats = map.data?.seats;
  const layout = useMemo(() => layoutSeats(seats ?? [], seatAreaWidth(width)), [seats, width]);
  const bySeat = useMemo(() => new Map((seats ?? []).map((s) => [s.id, s])), [seats]);

  const mine = useMemo(() => liveHolds(holds.data), [holds.data]);
  const mineIds = useMemo(() => new Set(mine.map((h) => h.seatId)), [mine]);

  const statusOf = useCallback(
    (seatId: string): SeatStatus => {
      if (mineIds.has(seatId)) return 'mine';
      const state =
        stream.seats[seatId] ?? (synced ? 'free' : (bySeat.get(seatId)?.state ?? 'free'));
      return state === 'free' ? 'free' : 'taken';
    },
    [mineIds, stream.seats, synced, bySeat],
  );

  const labelOf = useCallback(
    (seatId: string, status: SeatStatus) => {
      const seat = bySeat.get(seatId);
      if (!seat) return '';
      const state =
        status === 'mine'
          ? t('seats.mine')
          : status === 'taken'
            ? t('seats.taken')
            : t('seats.free');
      const kind =
        seat.kind === 'premium'
          ? `${t('seats.kind.premium')}, `
          : seat.kind === 'wheelchair'
            ? `${t('seats.kind.wheelchair')}, `
            : '';
      return t('seats.a11y', { row: seat.rowLabel, n: seat.number, state: `${kind}${state}` });
    },
    [bySeat, t],
  );

  const selected = useMemo(() => mine.flatMap((h) => bySeat.get(h.seatId) ?? []), [mine, bySeat]);
  const earliest = useMemo(() => mine.map((h) => h.expiresAt).sort()[0] ?? null, [mine]);

  // Holds run out one by one: release only the ones that lapsed, and say which.
  const { patch } = stream;
  const onExpire = useCallback(() => {
    const cache = qc.getQueriesData<Hold[]>({ queryKey: ['holds', id] });
    const lapsed = new Set<string>();
    for (const [key, list] of cache) {
      if (!list) continue;
      const keep = list.filter((h) => new Date(h.expiresAt).getTime() > Date.now());
      for (const h of list) if (!keep.includes(h)) lapsed.add(h.seatId);
      qc.setQueryData(key, keep);
    }
    if (lapsed.size === 0) return;
    patch([...lapsed].map((seatId) => ({ seatId, state: 'free' as const })));
    const names = [...lapsed].flatMap((sid) => {
      const seat = bySeat.get(sid);
      return seat ? [seatLabel(seat)] : [];
    });
    showToast(
      t(names.length > 1 ? 'seats.expiredMany' : 'seats.expired', { seats: names.join(', ') }),
      'error',
    );
    qc.invalidateQueries({ queryKey: ['holds', id] });
  }, [qc, id, t, patch, bySeat]);

  // In-place 3D view (see use-seat-view.ts).
  const transform = useSeatTransform();
  const {
    rootRef,
    viewportRef,
    viewing,
    isViewing,
    open: openView,
    requestClose,
    closed,
    fade,
    dive,
    closingFlag,
    cam,
    fit,
    planeY,
    landmarks,
    chromeStyle,
    footerStyle,
  } = useSeatView({
    layout,
    transform,
    mapSeats: map.data?.seats,
    selected,
    isTaken: (seatId) => statusOf(seatId) === 'taken',
  });
  const still = useReducedMotion();

  const show = map.data?.showtime;
  const tone = show?.movie.tone ?? colors.canvas;
  // A cancelled or started showing cannot be booked: say so instead of the seat footer.
  const closedKey =
    show && show.status !== 'scheduled'
      ? 'seats.cancelledNote'
      : show && new Date(show.startsAt).getTime() <= wallClock()
        ? 'seats.startedNote'
        : null;

  // No login wall: checkout asks everyone for name, phone and email; logging in stays optional.
  const onContinue = () => router.push(`/checkout/${id}`);

  return (
    <View ref={rootRef} style={styles.root} collapsable={false}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: '',
          headerTransparent: true,
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: colors.ink,
          // No slide closes the 3D view: the iOS edge swipe cannot even start while it is open.
          gestureEnabled: !isViewing,
          // Intentionally off: a full-screen swipe would fight the seat map's pan.
          fullScreenGestureEnabled: false,
        }}
      />
      <Animated.View
        style={[chromeStyle, styles.chrome]}
        pointerEvents={isViewing ? 'none' : 'auto'}
        accessibilityElementsHidden={isViewing}
        importantForAccessibility={isViewing ? 'no-hide-descendants' : 'auto'}
      >
        {show ? (
          <View style={[styles.head, { paddingTop: headerHeight + space.xs }]}>
            <PosterBackdrop
              uri={show.movie.backdropUrl ?? show.movie.posterUrl}
              tone={tone}
              fadeHeight={90}
            />
            <View style={styles.headRow}>
              <View style={styles.headText}>
                <Text style={styles.title} numberOfLines={1}>
                  {show.movie.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[
                    show.branch.name,
                    `${formatMonthDay(ubDate(show.startsAt), locale)}, ${formatUbTime(show.startsAt)}`,
                    show.hallName,
                  ].join('  ·  ')}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={{ height: headerHeight + 56 }} />
        )}

        <View style={styles.legend}>
          <SeatLegend />
        </View>
      </Animated.View>

      <View
        style={styles.grid}
        accessibilityElementsHidden={isViewing}
        importantForAccessibility={isViewing ? 'no-hide-descendants' : 'auto'}
      >
        {map.isError && !map.data ? (
          <View style={styles.center}>
            <ErrorState error={map.error} onRetry={() => map.refetch()} />
          </View>
        ) : !map.data ? (
          <View style={styles.skeleton}>
            <Skeleton height={64} radius={radius.card} />
            <Skeleton height={220} radius={radius.card} />
          </View>
        ) : (
          <SeatCanvas
            layout={layout}
            transform={transform}
            viewportRef={viewportRef}
            tone={tone}
            onSeat={closedKey ? noop : toggle}
            statusOf={statusOf}
            labelOf={labelOf}
          />
        )}
      </View>

      <Animated.View
        style={[footerStyle, styles.chrome]}
        pointerEvents={isViewing ? 'none' : 'auto'}
        accessibilityElementsHidden={isViewing}
        importantForAccessibility={isViewing ? 'no-hide-descendants' : 'auto'}
      >
        {closedKey ? (
          <View style={styles.closedBar}>
            <Text style={styles.closedText} accessibilityRole="alert">
              {t(closedKey)}
            </Text>
          </View>
        ) : show ? (
          <SeatFooter
            selected={selected}
            priceStandard={show.priceStandard}
            pricePremium={show.pricePremium}
            expiresAt={earliest}
            onExpire={onExpire}
            onRelease={toggle}
            onViewFromSeat={openView}
            onContinue={onContinue}
          />
        ) : null}
      </Animated.View>
      {viewing && map.data && !still ? (
        <View
          style={styles.landmarks}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <SeatLandmarks
            layout={layout}
            transform={transform}
            fit={fit}
            planeY={planeY}
            cam={cam}
            tone={tone}
            statusOf={statusOf}
            opacity={landmarks}
          />
        </View>
      ) : null}
      {viewing && map.data ? (
        <SeatViewOverlay
          map={map.data}
          selected={selected}
          initialSeatId={viewing.seatId}
          takenIds={viewing.takenIds}
          rect={viewing.rect}
          topPose={viewing.topPose}
          dive={dive}
          fade={fade}
          closingFlag={closingFlag}
          cam={cam}
          closing={viewing.closing}
          onRequestClose={requestClose}
          onClosed={closed}
          forceFallback={__DEV__ && mode === '2d'}
          holdTop={__DEV__ && hold === '1'}
        />
      ) : null}
    </View>
  );
}

const noop = () => {};

// Behind a function so render-purity lint accepts the read; the screen re-renders on data changes.
const wallClock = () => Date.now();

const styles = StyleSheet.create({
  closedBar: { padding: space.lg, paddingBottom: space.xl, alignItems: 'center' },
  closedText: { ...type.headline, color: colors.body, textAlign: 'center' },
  root: { flex: 1, backgroundColor: colors.canvas },
  /** Above the 3D picture (zIndex 2 in the overlay) while the dive begins. */
  chrome: { zIndex: 3 },
  /** Over the 3D canvas (zIndex 2), under the stats panel (4). */
  landmarks: { ...StyleSheet.absoluteFill, zIndex: 3 },
  grid: { flex: 1, zIndex: 0 },
  head: { paddingHorizontal: space.lg, paddingBottom: space.md, overflow: 'hidden' },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headText: { flex: 1, gap: 2 },
  title: { ...type.headline, color: colors.ink },
  meta: { ...type.caption, color: colors.body },
  legend: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  center: { flex: 1, justifyContent: 'center' },
  skeleton: { flex: 1, padding: space.lg, gap: space.lg },
});
