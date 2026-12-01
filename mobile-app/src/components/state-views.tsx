import { type ErrorBoundaryProps, useRouter } from 'expo-router';
import { CircleAlert, Film, type LucideIcon, WifiOff } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Pressable } from './pressable';

type EmptyProps = {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  action?: { label: string; onPress: () => void };
};

export function EmptyState({ title, hint, icon: Icon = Film, action }: EmptyProps) {
  return (
    <View style={styles.wrap}>
      <Icon size={40} color={colors.muted} strokeWidth={1.5} />
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {action ? <Pill label={action.label} onPress={action.onPress} /> : null}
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
      <Icon size={40} color={colors.muted} strokeWidth={1.5} />
      <Text style={styles.hint}>{offline ? t('error.network') : t('error.generic')}</Text>
      <Pill label={t('common.retry')} onPress={onRetry} />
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

function Pill({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.pill} onPress={onPress} accessibilityRole="button">
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', backgroundColor: colors.canvas },
  wrap: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xxxl,
    paddingHorizontal: space.xl,
  },
  title: { ...type.headline, color: colors.ink, textAlign: 'center' },
  hint: { ...type.body, color: colors.muted, textAlign: 'center' },
  pill: {
    borderCurve: 'continuous',
    backgroundColor: colors.fill,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  pillText: { ...type.bodyMedium, color: colors.ink },
  back: { alignSelf: 'center', paddingHorizontal: space.lg, paddingVertical: space.sm },
  backText: { ...type.body, color: colors.muted },
});
