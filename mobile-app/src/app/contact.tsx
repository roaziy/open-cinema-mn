import { router } from 'expo-router';
import { Mail, MapPin, Phone } from 'lucide-react-native';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SettingsRow, SettingsSection } from '@/components/settings-list';
import { FacebookMark, InstagramMark } from '@/components/social-mark';
import { EmptyState } from '@/components/state-views';
import { useI18n } from '@/i18n';
import { useBranches } from '@/lib/catalog';
import { contactItems } from '@/lib/contact';
import { prettyPhone } from '@/lib/format';
import { showToast } from '@/lib/toast';
import { colors, space } from '@/theme/tokens';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

// Expo inlines each EXPO_PUBLIC_ variable only when it is read by its full name.
const icons = {
  phone: Phone,
  email: Mail,
  facebook: FacebookMark,
  instagram: InstagramMark,
} as const;

const items = contactItems({
  EXPO_PUBLIC_CONTACT_PHONE: process.env.EXPO_PUBLIC_CONTACT_PHONE,
  EXPO_PUBLIC_CONTACT_EMAIL: process.env.EXPO_PUBLIC_CONTACT_EMAIL,
  EXPO_PUBLIC_CONTACT_FACEBOOK: process.env.EXPO_PUBLIC_CONTACT_FACEBOOK,
  EXPO_PUBLIC_CONTACT_INSTAGRAM: process.env.EXPO_PUBLIC_CONTACT_INSTAGRAM,
});

export default function ContactScreen() {
  const { t } = useI18n();
  // The cinemas are always there to reach, whatever contact lines this build was given.
  const branches = useBranches().data ?? [];
  const open = (url: string) => {
    Linking.openURL(url).catch(() => showToast(t('error.generic'), 'error'));
  };
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      {items.length === 0 && branches.length === 0 ? (
        <View>
          <EmptyState title={t('contact.empty')} />
        </View>
      ) : null}
      {items.length > 0 ? (
        <SettingsSection>
          {items.map((i) => (
            <SettingsRow
              key={i.key}
              icon={icons[i.key]}
              label={t(i.label)}
              value={i.key === 'phone' ? prettyPhone(i.value) : i.value}
              onPress={() => open(i.url)}
            />
          ))}
        </SettingsSection>
      ) : null}
      {branches.length > 0 ? (
        <SettingsSection title={t('contact.branches')}>
          {branches.map((b) => (
            <SettingsRow
              key={b.id}
              icon={MapPin}
              label={b.name}
              detail={b.address}
              onPress={() => router.push(`/cinema/${b.id}`)}
            />
          ))}
        </SettingsSection>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.lg, paddingBottom: space.xxxl, gap: space.xl },
});
