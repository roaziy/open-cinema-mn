import { router, useFocusEffect } from 'expo-router';
import { Check, Ticket } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { OfflineNote } from '@/components/offline-note';
import { Poster } from '@/components/poster';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { Skeleton } from '@/components/skeleton';
import { EmptyState, ErrorState } from '@/components/state-views';
import { StatusPill } from '@/components/status-pill';
import { ticketSummary } from '@/components/ticket-stub';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { formatMonthDay } from '@/lib/format';
import { confirmGuestLogin } from '@/lib/guest-login';
import { offlineSince, useTickets } from '@/lib/orders';
import { formatUbTime, type TicketView, ubDate } from '@/shared';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

type Scope = 'upcoming' | 'past';

export default function TicketsScreen() {
  const { t } = useI18n();
  const [scope, setScope] = useState<Scope>('upcoming');
  const { ready, user } = useAuth();
  const noSession = ready && !user;
  const guest = noSession || user?.role === 'guest';
  const q = useTickets(scope);
  const { refetch } = q;
  const [pulling, setPulling] = useState(false);

  // A ticket bought on another screen shows up the moment this tab is opened.
  useFocusEffect(
    useCallback(() => {
      // refetch() ignores `enabled`; without a session it would create a guest just to list nothing.
      if (user) refetch();
    }, [refetch, user]),
  );

  const header = (
    <View style={styles.head}>
      <Text style={styles.title} accessibilityRole="header">
        {t('tickets.title')}
      </Text>
      <Segmented
        value={scope}
        onChange={setScope}
        items={[
          { key: 'upcoming', label: t('tickets.upcoming') },
          { key: 'past', label: t('tickets.past') },
        ]}
      />
      <OfflineNote since={offlineSince(q.data)} />
    </View>
  );

  return (
    <FlatList
      style={styles.root}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
      data={q.data ?? []}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={header}
      renderItem={({ item }) => <Row ticket={item} />}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor={colors.muted}
          onRefresh={async () => {
            setPulling(true);
            await refetch();
            setPulling(false);
          }}
        />
      }
      ListEmptyComponent={
        q.isError ? (
          <ErrorState error={q.error} onRetry={() => refetch()} />
        ) : q.isPending && !noSession ? (
          <View style={styles.skeletons}>
            <Skeleton height={104} radius={radius.card} />
            <Skeleton height={104} radius={radius.card} />
          </View>
        ) : (
          <EmptyState
            icon={Ticket}
            title={t(scope === 'upcoming' ? 'tickets.emptyUpcoming' : 'tickets.emptyPast')}
            hint={
              guest ? t('tickets.guestHint') : scope === 'upcoming' ? t('tickets.empty') : undefined
            }
            action={
              guest
                ? {
                    label: t('login.title'),
                    onPress: async () => {
                      if (await confirmGuestLogin(t)) router.push('/login');
                    },
                  }
                : scope === 'upcoming'
                  ? { label: t('tickets.browse'), onPress: () => router.navigate('/') }
                  : undefined
            }
          />
        )
      }
    />
  );
}

function Row({ ticket }: { ticket: TicketView }) {
  const { t, locale } = useI18n();
  const seat = `${ticket.seat.rowLabel}${ticket.seat.number}`;
  const cancelled = ticket.status === 'cancelled';
  return (
    <Pressable
      style={styles.row}
      onPress={() => router.push(`/ticket/${ticket.id}`)}
      accessibilityRole="button"
      accessibilityLabel={ticketSummary(ticket, t, locale)}
    >
      {/* Only the film's own content is dimmed; the status badge keeps full contrast. */}
      <View style={[styles.rowBody, cancelled && styles.rowDim]}>
        <Poster uri={ticket.movie.posterUrl} width={54} radius={14} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {ticket.movie.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {formatMonthDay(ubDate(ticket.showtime.startsAt), locale)}
            {'  ·  '}
            {formatUbTime(ticket.showtime.startsAt)}
            {'  ·  '}
            {ticket.showtime.format}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {ticket.branch.name}
            {'  ·  '}
            {ticket.hallName}
          </Text>
        </View>
        <Text style={styles.seatCode}>{seat}</Text>
      </View>
      {cancelled ? (
        <StatusPill tone="danger" label={t('ticket.cancelledShort')} />
      ) : ticket.usedAt ? (
        <StatusPill tone="neutral" icon={Check} label={t('ticket.used')} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxxl, gap: space.md },
  head: { gap: space.md, paddingTop: space.lg, paddingBottom: space.xs },
  title: { ...type.largeTitle, color: colors.ink },
  skeletons: { gap: space.md },
  row: {
    borderCurve: 'continuous',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  rowBody: { flexDirection: 'row', gap: space.md },
  rowDim: { opacity: 0.6 },
  rowText: { flex: 1, gap: 2, justifyContent: 'center' },
  rowTitle: { ...type.headline, color: colors.ink },
  meta: { ...type.caption, color: colors.body },
  seatCode: { ...type.number, fontSize: 24, lineHeight: 30, color: colors.ink },
});
