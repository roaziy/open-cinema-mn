import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { CenteredScreen, EmptyState } from '@/components/state-views';
import { useI18n } from '@/i18n';

/** An address no screen claims: an old notification, a mistyped or outdated link. */
export default function NotFound() {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <CenteredScreen>
      <EmptyState
        icon={Compass}
        title={t('notFound.title')}
        hint={t('notFound.hint')}
        action={{ label: t('common.home'), onPress: () => router.replace('/') }}
      />
    </CenteredScreen>
  );
}
