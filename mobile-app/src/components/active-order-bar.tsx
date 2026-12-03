import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { orderHref, orderTitle, useActiveOrders } from '@/lib/active-orders';
import { mediaUrl } from '@/lib/http';
import { formatCountdown, useCountdown } from '@/lib/seats';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Pressable } from './pressable';
import { StatusPill } from './status-pill';

/** The native tab bar's resting height, above the home indicator. */
const TAB_BAR = 49;
const TAB_PATHS = new Set(['/', '/tickets', '/profile']);

/**
 * A capsule above the tab bar for the order still waiting for payment: film, seats, time left.
 * Rendered by the tabs layout, so checkout, pay and the seat screens (which cover the tabs) never
 * show it. Tapping goes to the booking, or back to the held seats.
 */
export function ActiveOrderBar() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { orders, refetch } = useActiveOrders();
  const pathname = usePathname();
  const newest = orders[0];
  const left = useCountdown(newest?.expiresAt ?? null);

  // Back on a tab (from a stack screen or another tab): read the server again.
  useEffect(() => {
    if (TAB_PATHS.has(pathname)) void refetch();
  }, [pathname, refetch]);

  if (!newest || left === null || left <= 0 || !TAB_PATHS.has(pathname)) return null;
  const title = orderTitle(newest);
  const time = formatCountdown(left);
  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(140)}
      style={[styles.wrap, { bottom: insets.bottom + TAB_BAR + space.sm }]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={() => router.push(orderHref(newest))}
        accessibilityRole="button"
        accessibilityLabel={t('active.a11y', { title, time })}
        style={styles.bar}
      >
        <Image
          source={mediaUrl(newest.movie.posterUrl)}
          style={styles.thumb}
          contentFit="cover"
          transition={150}
        />
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {orders.length > 1 ? <Text style={styles.more}>{`+${orders.length - 1}`}</Text> : null}
        <StatusPill label={time} tone={left <= 60 ? 'danger' : 'accent'} style={styles.time} />
        <ChevronRight size={18} color={colors.muted} strokeWidth={2} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg },
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.sm,
    paddingRight: space.md,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    backgroundColor: colors.raised,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
  },
  thumb: {
    width: 32,
    height: 40,
    borderRadius: radius.tile,
    borderCurve: 'continuous',
    backgroundColor: colors.fill,
  },
  title: { ...type.bodyMedium, color: colors.ink, flex: 1 },
  time: { alignSelf: 'center' },
  more: { ...type.footnote, color: colors.muted },
});
