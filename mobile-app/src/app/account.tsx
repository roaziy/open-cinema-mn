import { Stack } from 'expo-router';
import { BadgeCheck, Mail, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EmailEditor } from '@/components/email-editor';
import { Field } from '@/components/field';
import { Pressable } from '@/components/pressable';
import { SettingsRow, SettingsSection } from '@/components/settings-list';
import { StatusPill } from '@/components/status-pill';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { prettyPhone } from '@/lib/format';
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
      <Stack.Screen
        options={{
          headerRight: () =>
            busy ? (
              <ActivityIndicator color={colors.action} />
            ) : dirty ? (
              <Pressable
                onPress={save}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('account.save')}
              >
                <Text style={styles.headerSave}>{t('account.save')}</Text>
              </Pressable>
            ) : null,
        }}
      />
      <View style={styles.block}>
        <Text style={styles.group}>{t('account.name')}</Text>
        <View style={styles.card}>
          <Field
            value={name}
            onChangeText={setName}
            placeholder={t('account.namePlaceholder')}
            maxLength={80}
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="done"
            onSubmitEditing={save}
          />
        </View>
      </View>

      <SettingsSection>
        {user.phone ? (
          <SettingsRow icon={Phone} label={t('profile.phone')} value={prettyPhone(user.phone)} />
        ) : null}
        <SettingsRow
          icon={Mail}
          label={t('profile.email')}
          value={user.email ?? t('account.emailNone')}
          trailing={
            user.email && user.emailVerified ? (
              <StatusPill tone="success" icon={BadgeCheck} label={t('profile.verified')} />
            ) : undefined
          }
          onPress={() => setEditingEmail(true)}
        />
      </SettingsSection>

      <EmailEditor hasEmail={!!user.email} open={editingEmail} onOpenChange={setEditingEmail} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxxl },
  block: { gap: space.sm },
  group: { ...type.footnote, color: colors.muted, marginLeft: space.xs },
  card: {
    padding: space.md,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  headerSave: { ...type.headline, color: colors.action },
});
