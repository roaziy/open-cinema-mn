import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { CalendarPlus } from 'lucide-react-native';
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

/** Apple's own Wallet button, when this build has the module and the device can add passes. */
const NativeWallet = AddPassButton && canAddPasses() ? AddPassButton : null;
const hasWallet = !!NativeWallet || process.env.EXPO_OS === 'ios';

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
          headerRight: booking
            ? () => (
                <Pressable onPress={() => router.dismissAll()} accessibilityRole="button">
                  <Text style={styles.done}>{t('common.done')}</Text>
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

/** Right after paying: the receipt prints, then Wallet for each ticket and Calendar once. */
function Paid({ booking }: { booking: BookingView }) {
  const { t } = useI18n();
  const { tickets, failed } = useBookingTickets(booking.ticketIds);
  const several = (tickets?.length ?? 0) > 1;
  return (
    <View style={styles.block}>
      <ReceiptPrinter booking={booking} tickets={tickets} />
      {failed ? <ErrorState error={failed.error} onRetry={() => failed.refetch()} /> : null}
      {tickets ? (
        <View style={styles.actions}>
          {tickets.map((tk) => (
            <View key={tk.id} style={styles.walletRow}>
              {several && hasWallet ? (
                <Text style={styles.count}>
                  {t('ticket.seat')} {tk.seat.rowLabel}
                  {tk.seat.number}
                </Text>
              ) : null}
              <WalletButton ticket={tk} />
            </View>
          ))}
          <CalendarButton ticket={tickets[0] as TicketView} />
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
      {ticket.status === 'valid' ? (
        <View style={styles.actions}>
          <WalletButton ticket={ticket} />
          <CalendarButton ticket={ticket} />
        </View>
      ) : null}
    </View>
  );
}

function WalletButton({ ticket }: { ticket: TicketView }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const wallet = async () => {
    if (busy) return;
    setBusy(true);
    const res = await addToWallet(ticket.id, t);
    setBusy(false);
    if (!res.ok) {
      haptic.error();
      showToast(res.message, 'error');
    }
  };

  if (NativeWallet) {
    // Apple draws the button (and its font); the frame around it is the app's, so it matches
    // the Calendar button below.
    return (
      <View style={[styles.action, styles.walletFrame, busy && styles.busy]}>
        <NativeWallet variant="black" onPress={wallet} style={styles.passButton} />
      </View>
    );
  }
  if (process.env.EXPO_OS !== 'ios') return null;
  return (
    <Pressable
      style={[styles.action, busy && styles.busy]}
      onPress={wallet}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={t('ticket.wallet')}
    >
      {busy ? (
        <ActivityIndicator color={colors.ink} />
      ) : (
        <Text style={styles.actionText}>{t('ticket.wallet')}</Text>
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
    <Pressable style={styles.action} onPress={calendar} accessibilityRole="button">
      <CalendarPlus size={20} strokeWidth={1.75} color={colors.ink} />
      <Text style={styles.actionText}>{t('ticket.calendar')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  pad: { paddingHorizontal: space.lg, gap: space.xxl },
  done: { ...type.bodyMedium, color: colors.action },
  block: { gap: space.md },
  count: { ...type.footnote, color: colors.muted, marginLeft: space.xs },
  actions: { gap: space.sm },
  walletRow: { gap: space.sm },
  action: {
    borderCurve: 'continuous',
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderRadius: radius.card,
    // The raised tone matches Apple's dark Wallet button, so both actions read as a pair.
    backgroundColor: colors.raised,
  },
  busy: { opacity: 0.6 },
  walletFrame: { overflow: 'hidden', paddingHorizontal: 0 },
  passButton: StyleSheet.absoluteFill,
  actionText: { ...type.headline, color: colors.ink },
});
