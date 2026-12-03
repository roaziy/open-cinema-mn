import { router } from 'expo-router';
import { Coins, RotateCcw, Ticket, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MemberCard } from '@/components/member-card';
import { Skeleton } from '@/components/skeleton';
import { EmptyState, ErrorState } from '@/components/state-views';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { formatMonthDay } from '@/lib/format';
import { confirmGuestLogin } from '@/lib/guest-login';
import { useMyPoints } from '@/lib/loyalty';
import { signedPoints } from '@/lib/member';
import { ubDate } from '@/shared';
import { colors, hairlineWidth, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

export default function PointsScreen() {
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const guest = ready && (!user || user.role === 'guest');
  const { data, isPending, isError, error, refetch } = useMyPoints();
  const [pulling, setPulling] = useState(false);

  const onRefresh = async () => {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={onRefresh} tintColor={colors.muted} />
      }
    >
      {guest ? (
        <EmptyState
          icon={Coins}
          title={t('points.title')}
          hint={t('profile.guestHint')}
          action={{
            label: t('login.title'),
            onPress: async () => {
              if (await confirmGuestLogin(t)) router.push('/login');
            },
          }}
        />
      ) : isPending ? (
        <>
          <Skeleton height={140} radius={radius.panel} />
          <Skeleton height={54} radius={radius.card} />
          <Skeleton height={54} radius={radius.card} />
        </>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <MemberCard
            name={user?.name ?? user?.phone ?? t('profile.member')}
            phone={user?.name ? user.phone : null}
            memberNo={data.memberNo}
            points={data.balance}
          />

          {data.entries.length === 0 ? (
            <EmptyState icon={Coins} title={t('points.empty')} hint={t('points.emptyHint')} />
          ) : (
            <View style={styles.list}>
              {data.entries.map((e, i) => (
                <View key={e.id} style={[styles.row, i > 0 && styles.divider]}>
                  <View style={styles.kindIcon} accessibilityElementsHidden>
                    {e.kind === 'redeem' ? (
                      <Ticket size={18} color={colors.muted} strokeWidth={1.75} />
                    ) : e.kind === 'restore' ? (
                      <RotateCcw size={18} color={colors.muted} strokeWidth={1.75} />
                    ) : e.kind === 'reverse' ? (
                      <Undo2 size={18} color={colors.muted} strokeWidth={1.75} />
                    ) : (
                      <Coins size={18} color={colors.muted} strokeWidth={1.75} />
                    )}
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {e.kind === 'redeem'
                        ? t('points.redeem')
                        : e.kind === 'restore'
                          ? t('points.restore')
                          : (e.movieTitle ?? t('points.bonus'))}
                    </Text>
                    <Text style={styles.rowSub}>
                      {[
                        formatMonthDay(ubDate(new Date(e.createdAt)), locale),
                        e.kind === 'reverse' ? t('points.reversed') : null,
                      ]
                        .filter(Boolean)
                        .join('  ·  ')}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.amount,
                      { color: e.points < 0 ? colors.danger : colors.success },
                    ]}
                  >
                    {signedPoints(e.points)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  divider: { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline },
  rowText: { flex: 1, gap: 2 },
  kindIcon: { width: 24, alignItems: 'center' },
  rowTitle: { ...type.bodyMedium, color: colors.ink },
  rowSub: { ...type.caption, color: colors.muted },
  amount: { ...type.number },
});
