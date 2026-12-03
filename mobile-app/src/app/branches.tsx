import { router } from 'expo-router';
import { Building2, Check, type LucideIcon, MapPin } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BranchPhoto } from '@/components/branch-photo';
import { Fade } from '@/components/fade';
import { Pressable } from '@/components/pressable';
import { Skeleton } from '@/components/skeleton';
import { ErrorState } from '@/components/state-views';
import { useI18n } from '@/i18n';
import { setBranchId, useBranchId } from '@/lib/branch';
import { useBranches } from '@/lib/catalog';
import { colors, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';

export { ScreenError as ErrorBoundary } from '@/components/state-views';

/** Form sheet: pick the preferred branch (or all of them). */
export default function BranchesSheet() {
  const { t } = useI18n();
  const selected = useBranchId();
  const { data, isPending, isError, error, refetch } = useBranches();

  const choose = (id: string | null) => {
    setBranchId(id);
    router.back();
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {t('branch.title')}
      </Text>
      {isPending ? (
        <View style={styles.card}>
          <Skeleton height={52} />
          <Skeleton height={140} radius={radius.panel} />
          <Skeleton height={140} radius={radius.panel} />
        </View>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : (
        <>
          <View style={styles.card}>
            <Row
              icon={Building2}
              title={t('branch.all')}
              on={selected === null}
              onPress={() => choose(null)}
            />
          </View>
          {data.map((b) => (
            <Pressable
              key={b.id}
              style={styles.photoCard}
              onPress={() => choose(b.id)}
              accessibilityRole="button"
              accessibilityLabel={`${b.name}, ${b.address}`}
              accessibilityState={{ selected: selected === b.id }}
            >
              <BranchPhoto
                branch={b}
                style={StyleSheet.absoluteFill}
                iconSize={28}
                iconInset={56}
              />
              <View style={styles.photoFade} pointerEvents="none">
                <Fade color={colors.shade} strength={0.82} />
              </View>
              <View style={styles.photoText}>
                <Text style={styles.photoTitle} numberOfLines={1}>
                  {b.name}
                </Text>
                <View style={styles.photoAddr}>
                  <MapPin size={13} color={colors.body} strokeWidth={2} />
                  <Text style={styles.photoSub} numberOfLines={1}>
                    {b.address}
                  </Text>
                </View>
              </View>
              {selected === b.id ? (
                <View style={styles.tick}>
                  <Check size={16} color={colors.onAction} strokeWidth={2.75} />
                </View>
              ) : null}
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function Row(props: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={styles.row}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: props.on }}
    >
      <props.icon size={20} color={colors.muted} strokeWidth={1.75} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{props.title}</Text>
        {props.subtitle ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {props.subtitle}
          </Text>
        ) : null}
      </View>
      {props.on ? (
        <View style={styles.rowTick}>
          <Check size={16} color={colors.onAction} strokeWidth={2.75} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.lg, gap: space.lg },
  title: { ...type.title, color: colors.ink, marginTop: space.sm },
  card: {
    borderCurve: 'continuous',
    backgroundColor: colors.fill,
    borderRadius: radius.panel,
    padding: space.sm,
    gap: space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.inner,
  },
  rowText: { flex: 1, gap: 2 },
  // Photo card: the building fills it, the name sits on a dark fade at its foot.
  photoCard: {
    height: 140,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.fill,
  },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 96 },
  photoText: { position: 'absolute', left: space.lg, right: space.lg, bottom: space.md, gap: 2 },
  photoTitle: { fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink },
  photoAddr: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  photoSub: { ...type.caption, color: colors.body, flexShrink: 1 },
  tick: {
    position: 'absolute',
    top: space.md,
    right: space.md,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTick: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { ...type.bodyMedium, color: colors.ink },
  rowSub: { ...type.caption, color: colors.muted },
});
