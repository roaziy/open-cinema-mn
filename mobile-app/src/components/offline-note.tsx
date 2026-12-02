import { WifiOff } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import { useI18n } from '@/i18n';
import { formatUbTime, ubDate } from '@/shared';
import { space } from '@/theme/tokens';
import { StatusPill } from './status-pill';

/** "14:05", or "11.06 14:05" when it was saved on another Ulaanbaatar day. */
function stamp(since: string): string {
  const time = formatUbTime(since);
  const day = ubDate(since);
  return day === ubDate(new Date()) ? time : `${day.slice(5).replace('-', '.')} ${time}`;
}

/** Quiet line shown when a ticket comes from the stored copy because there is no connection. */
export function OfflineNote({ since }: { since: string | null }) {
  const { t } = useI18n();
  if (!since) return null;
  return (
    <StatusPill
      tone="neutral"
      icon={WifiOff}
      label={t('tickets.offline', { time: stamp(since) })}
      style={styles.note}
    />
  );
}

const styles = StyleSheet.create({
  note: { alignSelf: 'center', marginVertical: space.sm },
});
