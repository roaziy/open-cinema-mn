import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/button';
import { EmailEditor } from '@/components/email-editor';
import { Field } from '@/components/field';
import { OtpEntry } from '@/components/otp-entry';
import { Pressable } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { useI18n } from '@/i18n';
import { getUser, requestOtp } from '@/lib/auth';
import { getContact } from '@/lib/checkout-store';
import { prettyPhone } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { localPhone } from '@/lib/local-phone';
import { loginKeepingHolds } from '@/lib/login-flow';
import { needsEmail } from '@/lib/member';
import { otpErrorKey } from '@/lib/otp-errors';
import { afterCode, afterLogin } from '@/lib/purchase-flow';
import { seatKeys, seatLabel } from '@/lib/seats';
import { showToast } from '@/lib/toast';
import { normalizeEmail, normalizePhone, type OtpChannel, type SeatMap } from '@/shared';
import { colors, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

type Mode = 'phone' | 'email';

export default function LoginScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { showtimeId, next } = useLocalSearchParams<{ showtimeId?: string; next?: string }>();

  const [mode, setMode] = useState<Mode>('phone');
  const [value, setValue] = useState('');
  const [step, setStep] = useState<'contact' | 'code'>('contact');
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Step 2 of the same sign-in: the email tickets are sent to (phone accounts only).
  const [pendingExit, setPendingExit] = useState<{ held: number; lost: string[] } | null>(null);

  const channel: OtpChannel = mode === 'phone' ? 'sms' : 'email';
  const normalized = mode === 'phone' ? normalizePhone(value) : normalizeEmail(value);

  const send = async () => {
    if (!normalized || busy) return;
    setBusy(true);
    setError(null);
    try {
      await requestOtp(channel, normalized);
      setTarget(normalized);
      setStep('code');
    } catch (e) {
      haptic.error();
      setError(t(otpErrorKey(e)));
    } finally {
      setBusy(false);
    }
  };

  /** Throws on a wrong code; the code step shows it. */
  const verify = async (digits: string) => {
    if (!target) return;
    // The login clears cached data for the old identity: keep the seat names for the message.
    const seatMap = showtimeId ? qc.getQueryData<SeatMap>(seatKeys.map(showtimeId)) : undefined;
    const { lostSeatIds, heldCount } = await loginKeepingHolds(channel, target, digits, showtimeId);
    haptic.success();
    const exit = { held: heldCount, lost: lostLabels(seatMap, lostSeatIds) };
    if (afterCode({ needsEmail: needsEmail(getUser()) }) === 'email') setPendingExit(exit);
    else finish(exit);
  };

  const finish = ({ held, lost }: { held: number; lost: string[] }) => {
    const toast = (msg: string) => setTimeout(() => showToast(msg, 'error', 5000), 400);
    switch (afterLogin({ showtimeId, next, heldCount: held, lostCount: lost.length })) {
      case 'seats-empty':
        router.dismissTo(`/showtime/${showtimeId}`);
        toast(
          lost.length > 0 ? t('seats.lost', { seats: lost.join(', ') }) : t('seats.expiredNone'),
        );
        break;
      case 'checkout':
        router.dismissTo(`/showtime/${showtimeId}`);
        router.push(`/checkout/${showtimeId}`);
        break;
      case 'seats':
        router.dismissTo(`/showtime/${showtimeId}`);
        if (lost.length > 0) toast(t('seats.lost', { seats: lost.join(', ') }));
        break;
      default:
        router.dismiss();
    }
  };

  const lostLabels = (map: SeatMap | undefined, seatIds: string[]): string[] =>
    seatIds.flatMap((sid) => {
      const seat = map?.seats.find((x) => x.id === sid);
      return seat ? [seatLabel(seat)] : [];
    });

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    haptic.select();
    setMode(m);
    setValue('');
    setError(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[styles.body, { paddingTop: space.xxl, paddingBottom: insets.bottom + space.lg }]}
      >
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {pendingExit
              ? t('login.emailStepTitle')
              : step === 'contact'
                ? t('login.title')
                : t('login.codeTitle')}
          </Text>
          <Pressable
            style={styles.close}
            onPress={() => router.dismiss()}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <Text style={styles.closeText}>{t('common.cancel')}</Text>
          </Pressable>
        </View>

        {pendingExit ? (
          <Animated.View entering={FadeIn.duration(160)} style={styles.stack}>
            <Text style={styles.fieldLabel}>{t('login.emailStep')}</Text>
            <EmailEditor
              hasEmail={false}
              defaultOpen
              initialEmail={getContact()?.email ?? ''}
              onDone={() => finish(pendingExit)}
            />
          </Animated.View>
        ) : step === 'contact' ? (
          <Animated.View entering={FadeIn.duration(160)} style={styles.stack}>
            <Segmented
              feedback={false}
              value={mode}
              onChange={switchMode}
              items={[
                { key: 'phone', label: t('login.phone') },
                { key: 'email', label: t('login.email') },
              ]}
            />

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>
                {t(mode === 'phone' ? 'login.phoneLabel' : 'login.emailLabel')}
              </Text>
              <Field
                key={mode}
                prefix={mode === 'phone' ? '+976' : undefined}
                error={error !== null}
                value={value}
                onChangeText={(v) => {
                  setValue(mode === 'phone' ? localPhone(v) : v);
                  setError(null);
                }}
                autoFocus
                autoCorrect={false}
                autoCapitalize="none"
                keyboardType={mode === 'phone' ? 'phone-pad' : 'email-address'}
                textContentType={mode === 'phone' ? 'telephoneNumber' : 'emailAddress'}
                autoComplete={mode === 'phone' ? 'tel' : 'email'}
                placeholder={t(
                  mode === 'phone' ? 'login.phonePlaceholder' : 'login.emailPlaceholder',
                )}
                returnKeyType="go"
                onSubmitEditing={send}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <Button label={t('login.next')} disabled={!normalized} loading={busy} onPress={send} />
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(160)}>
            <OtpEntry
              sentTo={target && mode === 'phone' ? prettyPhone(target) : (target ?? '')}
              onVerify={verify}
              onResend={() => requestOtp(channel, target ?? '')}
              onChange={() => {
                setStep('contact');
                setError(null);
              }}
            />
          </Animated.View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  body: { flex: 1, paddingHorizontal: space.xl, gap: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...type.title, color: colors.ink },
  close: { paddingVertical: space.xs, paddingLeft: space.md },
  closeText: { ...type.bodyMedium, color: colors.body },
  stack: { gap: space.lg },
  field: { gap: space.sm },
  fieldLabel: { ...type.caption, color: colors.muted },
  error: { ...type.caption, color: colors.danger },
});
