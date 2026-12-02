import { BadgeCheck, Mail, PenLine, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmailEditor } from '@/components/email-editor';
import { Field } from '@/components/field';
import { Pressable } from '@/components/pressable';
import { SettingsRow, SettingsSection } from '@/components/settings-list';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { saveName } from '@/lib/profile';
import { showToast } from '@/lib/toast';
import { colors, radius, space } from '@/theme/tokens';
import { type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

export default function AccountScreen() {
  const { t } = useI18n();
  const { user } = useAuth();
  const saved = user?.name ?? '';
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const trimmed = name.trim();
  const dirty = trimmed.length > 0 && trimmed !== saved;

  const save = async () => {
    if (!dirty || busy) return;
    setBusy(true);
    try {
      await saveName(trimmed);
      haptic.success();
      showToast(t('account.saved'));
    } catch {
      haptic.error();
      showToast(t('error.generic'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.block}>
        <Text style={styles.group}>{t('account.name')}</Text>
        <Field
          onCanvas
          value={name}
          onChangeText={setName}
          placeholder={t('account.namePlaceholder')}
          maxLength={80}
          autoCapitalize="words"
          textContentType="name"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        {dirty ? (
          <Pressable
            style={[styles.primary, busy && styles.disabled]}
            disabled={busy}
            onPress={save}
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy }}
          >
            {busy ? (
              <ActivityIndicator color={colors.onAction} />
            ) : (
              <Text style={styles.primaryText}>{t('account.save')}</Text>
            )}
          </Pressable>
        ) : null}
      </View>

      <SettingsSection>
        {user.phone ? (
          <SettingsRow icon={Phone} label={t('profile.phone')} value={user.phone} />
        ) : null}
        <SettingsRow
          icon={Mail}
          label={t('profile.email')}
          detail={user.email ?? t('account.emailMissing')}
          trailing={
            user.email && user.emailVerified ? (
              // The status sits on the row it describes, not as loose text under the card.
              <View style={styles.verified}>
                <BadgeCheck size={14} color={colors.success} strokeWidth={2} />
                <Text style={styles.verifiedText}>{t('profile.verified')}</Text>
              </View>
            ) : undefined
          }
        />
        <SettingsRow
          icon={PenLine}
          label={t(user.email ? 'profile.emailChange' : 'profile.emailAdd')}
          onPress={() => setEditingEmail(true)}
        />
      </SettingsSection>

      <EmailEditor
        hasEmail={!!user.email}
        open={editingEmail}
        onOpenChange={setEditingEmail}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
  block: { gap: space.sm },
  group: { ...type.footnote, color: colors.muted, marginLeft: space.xs },
  primary: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    backgroundColor: colors.action,
  },
  primaryText: { ...type.headline, color: colors.onAction },
  disabled: { opacity: 0.4 },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: space.sm,
    borderRadius: radius.pill,
    backgroundColor: `${colors.success}1F`,
  },
  verifiedText: { ...type.footnote, color: colors.success },
});
