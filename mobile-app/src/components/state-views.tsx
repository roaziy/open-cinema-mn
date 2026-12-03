import { type ErrorBoundaryProps, useRouter } from 'expo-router';
import { CircleAlert, Film, type LucideIcon, WifiOff } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Button } from './button';
import { Pressable } from './pressable';

type EmptyProps = {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  iconColor?: string;
  action?: { label: string; onPress: () => void };
};

export function EmptyState({
  title,
  hint,
  icon: Icon = Film,
  iconColor = colors.body,
  action,
}: EmptyProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.tile}>
        <Icon size={28} color={iconColor} strokeWidth={1.75} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {action ? (
        <View style={styles.action}>
          <Button variant="secondary" size="md" label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

/** The copy and icon say what failed (offline or not); the icon is a quiet grey either way. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useI18n();
  const offline = error instanceof ApiError && error.status === 0;
  const Icon = offline ? WifiOff : CircleAlert;
  return (
    <View style={styles.wrap}>
      <View style={styles.tile}>
        <Icon size={28} color={colors.body} strokeWidth={1.75} />
      </View>
      <Text style={styles.title}>
        {offline ? t('error.networkTitle') : t('error.genericTitle')}
      </Text>
      <Text style={styles.hint}>{offline ? t('error.network') : t('error.generic')}</Text>
      <View style={styles.action}>
        <Button variant="secondary" size="md" label={t('common.retry')} onPress={onRetry} />
      </View>
    </View>
  );
}

/** A whole screen of canvas with its content centred: for screens that only say one thing. */
export function CenteredScreen({ children }: { children: ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

/**
 * What a screen that threw while rendering turns into: it says so, retries, or goes back, and
 * every other screen stays as it was. Export it as the route's `ErrorBoundary`.
 */
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <CenteredScreen>
      <ErrorState error={error} onRetry={retry} />
      {router.canGoBack() ? (
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.back}>
          <Text style={styles.backText}>{t('common.back')}</Text>
        </Pressable>
      ) : null}
    </CenteredScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: colors.canvas },
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 320,
    gap: 6,
    paddingVertical: space.xxxl,
    paddingHorizontal: space.xl,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  title: { ...type.title, color: colors.ink, textAlign: 'center' },
  hint: { ...type.body, color: colors.muted, textAlign: 'center', maxWidth: 300 },
  action: { marginTop: space.md },
  back: { alignSelf: 'center', paddingHorizontal: space.lg, paddingVertical: space.sm },
  backText: { ...type.body, color: colors.muted },
});
