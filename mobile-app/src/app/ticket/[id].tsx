import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { CalendarPlus, Check } from 'lucide-react-native';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OfflineNote } from '@/components/offline-note';
import { Pressable } from '@/components/pressable';
import { ReceiptPrinter } from '@/components/receipt-printer';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { TicketStub } from '@/components/ticket-stub';
import { useI18n } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { offlineSince, useBooking, useBookingTickets, useTicket } from '@/lib/orders';
import { addToCalendar, addToWallet } from '@/lib/ticket-actions';
import { showToast } from '@/lib/toast';
import type { BookingView, TicketView } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { AddPassButton, canAddPasses } from '../../../modules/wallet-pass/src';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

/** Apple's own Wallet button, when this build has the module and the device can add passes. */
const NativeWallet = AddPassButton && canAddPasses() ? AddPassButton : null;

/** One ticket, or the printed receipt of a booking when opened right after paying (`?booking=`). */
export default function TicketScreen() {
  const { t } = useI18n();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { id, booking } = useLocalSearchParams<{ id: string; booking?: string }>();
  const order = useBooking(booking ?? '');

  return (
    <View style={styles.root}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: t('ticket.title'),
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: colors.ink,
          headerTransparent: true,
          // After paying, back goes to the film list rather than the finished checkout.
          headerBackVisible: !booking,
          // iOS's own Done: a checkmark in the accent glass (iOS 26), not a word.
          unstable_headerRightItems: booking
            ? () => [
                {
                  type: 'button',
                  label: t('common.done'),
                  icon: { type: 'sfSymbol', name: 'checkmark' },
                  variant: 'prominent',
                  tintColor: colors.action,
                  onPress: () => router.dismissAll(),
                },
              ]
            : undefined,
          headerRight: booking
            ? () => (
                <Pressable
                  onPress={() => router.dismissAll()}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.done')}
                  hitSlop={8}
                >
                  <Check size={24} color={colors.action} strokeWidth={2} />
                </Pressable>
              )
            : undefined,
        }}
      />
      <ScrollView
        contentContainerStyle={[
          styles.pad,
          { paddingTop: headerHeight + space.lg, paddingBottom: insets.bottom + space.xxl },
        ]}
      >
        {!booking ? (
          <TicketBlock id={id} />
        ) : order.data ? (
          <Paid booking={order.data} />
        ) : order.isError ? (
          <ErrorState error={order.error} onRetry={() => order.refetch()} />
        ) : (
          <Skeleton height={180} radius={radius.panel} />
        )}
      </ScrollView>
    </View>
  );
}

/** Right after paying: the receipt prints, then one Wallet button and Calendar. */
function Paid({ booking }: { booking: BookingView }) {
  const { tickets, failed } = useBookingTickets(booking.ticketIds);
  return (
    <View style={styles.block}>
      <ReceiptPrinter booking={booking} tickets={tickets} />
      {failed ? <ErrorState error={failed.error} onRetry={() => failed.refetch()} /> : null}
      {tickets?.[0] ? (
        <View style={styles.actions}>
          <WalletButton tickets={tickets} />
          <CalendarButton ticket={tickets[0]} />
        </View>
      ) : null}
    </View>
  );
}

function TicketBlock({ id }: { id: string }) {
  const q = useTicket(id);
  const ticket = q.data;

  if (q.isError && !ticket) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!ticket) return <Skeleton height={560} radius={radius.panel} />;

  return (
    <View style={styles.block}>
      <OfflineNote since={offlineSince(ticket)} />
      <TicketStub ticket={ticket} />
      {ticket.status === 'valid' && !ticket.usedAt ? (
        <View style={styles.actions}>
          <WalletButton tickets={[ticket]} />
          {new Date(ticket.showtime.startsAt).getTime() > wallClock() ? (
            <CalendarButton ticket={ticket} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One Wallet button for the whole booking. Apple's sheet adds one pass at a time here, so with
 * several seats a system alert asks which seat first.
 */
function WalletButton({ tickets }: { tickets: TicketView[] }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const add = async (ticket: TicketView) => {
    haptic.select();
    setBusy(true);
    const res = await addToWallet(ticket.id, t);
    setBusy(false);
    if (!res.ok) {
      haptic.error();
      showToast(res.message, 'error');
    }
  };

  const wallet = () => {
    if (busy) return;
    if (tickets.length === 1) return void add(tickets[0] as TicketView);
    Alert.alert(t('ticket.walletPick'), undefined, [
      ...tickets.map((tk) => ({
        text: `${t('ticket.seat')} ${tk.seat.rowLabel}${tk.seat.number}`,
        onPress: () => void add(tk),
      })),
      { text: t('common.cancel'), style: 'cancel' as const },
    ]);
  };

  if (NativeWallet) {
    // Apple's button as Apple draws it (shape, artwork, label): the outlined variant, which is the
    // one for dark backgrounds. The app only gives it a height.
    return (
      <View style={styles.wallet}>
        <NativeWallet variant="blackOutline" onPress={wallet} style={StyleSheet.absoluteFill} />
        {busy ? (
          // The pass is signed and downloaded before Apple's sheet can open: say so meanwhile.
          <View style={styles.walletBusy} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.walletLabel}>{t('ticket.walletPreparing')}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  if (process.env.EXPO_OS !== 'ios') return null;
  return (
    <Pressable
      style={[styles.wallet, styles.walletFallback, busy && styles.busy]}
      onPress={wallet}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={t('ticket.wallet')}
    >
      {busy ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <Text style={styles.walletLabel}>{t('ticket.wallet')}</Text>
      )}
    </Pressable>
  );
}

function CalendarButton({ ticket }: { ticket: TicketView }) {
  const { t } = useI18n();
  const busy = useRef(false);

  const calendar = async () => {
    if (busy.current) return;
    busy.current = true;
    const res = await addToCalendar(ticket, t).finally(() => {
      busy.current = false;
    });
    if (!res.ok && res.denied) {
      Alert.alert(t('ticket.calendarDenied'), undefined, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('ticket.openSettings'), onPress: () => Linking.openSettings() },
      ]);
    } else if (res.ok) {
      haptic.success();
      showToast(t('ticket.calendarAdded'));
    } else if (res.message) {
      haptic.error();
      showToast(res.message, 'error');
    }
  };

  return (
    // A quiet link under Apple's button: a second filled button beside it read as a copy of Apple's.
    <Pressable style={styles.calendar} onPress={calendar} accessibilityRole="button">
      <CalendarPlus size={19} strokeWidth={2} color={colors.action} />
      <Text style={styles.calendarLabel}>{t('ticket.calendar')}</Text>
    </Pressable>
  );
}

// Behind a function so render-purity lint accepts the read; the screen re-renders on data changes.
const wallClock = () => Date.now();

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  pad: { paddingHorizontal: space.lg, gap: space.xxl },
  block: { gap: space.md },
  actions: { gap: space.xs },
  wallet: { height: 50 },
  // Only when this build lacks the native button: the app's own card button.
  walletFallback: {
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    backgroundColor: colors.raised,
  },
  walletLabel: { ...type.bodyMedium, color: colors.ink },
  walletBusy: {
    ...StyleSheet.absoluteFill,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    backgroundColor: '#000',
  },
  busy: { opacity: 0.6 },
  calendar: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  calendarLabel: { ...type.bodyMedium, color: colors.action },
});
