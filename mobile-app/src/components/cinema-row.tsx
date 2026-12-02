import { MapPin } from 'lucide-react-native';
import { FlatList, Linking, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useI18n } from '@/i18n';
import { useBranches } from '@/lib/catalog';
import type { Branch } from '@/shared';
import { colors, hueFor, radius, space } from '@/theme/tokens';
import { fonts, type } from '@/theme/type';
import { BranchPhoto } from './branch-photo';
import { Fade } from './fade';
import { Pressable } from './pressable';

/** How much of the next card shows at the edge. */
const PEEK = 40;
const CARD_H = 172;

/** The first letters of a branch's first two words: its mark until branches have logos. */
const initials = (name: string): string =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();

/** Opens the branch in Maps, to find the way there. */
const openMap = (b: Branch) =>
  Linking.openURL(
    `http://maps.apple.com/?ll=${b.lat},${b.lng}&q=${encodeURIComponent(b.name)}`,
  ).catch(() => {});

/**
 * The cinemas at the foot of home: each its building photo with the branch's mark, name and
 * address over a fade; one card at a time, the next peeking. A tap opens it in Maps.
 */
export function CinemaRow() {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const branches = useBranches().data;
  if (!branches?.length) return null;
  const cardW = width - space.lg * 2 - PEEK;
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {t('showtimes.cinemas')}
      </Text>
      <FlatList
        data={branches}
        keyExtractor={(b) => b.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + space.md}
        decelerationRate="fast"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            style={[styles.card, { width: cardW }]}
            onPress={() => openMap(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.address}`}
          >
            <BranchPhoto
              branch={item}
              style={StyleSheet.absoluteFill}
              iconSize={28}
              iconInset={70}
            />
            <View style={styles.fade} pointerEvents="none">
              <Fade color="#000000" strength={0.85} />
            </View>
            <View style={styles.foot} pointerEvents="none">
              <View style={[styles.mark, { backgroundColor: hueFor(item.id) }]}>
                <Text style={styles.markText}>{initials(item.name)}</Text>
              </View>
              <View style={styles.text}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <View style={styles.addrRow}>
                  <MapPin size={14} color={colors.body} strokeWidth={2} />
                  <Text style={styles.addr} numberOfLines={2}>
                    {item.address}
                  </Text>
                </View>
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md, marginTop: space.xxl },
  heading: { ...type.title, color: colors.ink, paddingHorizontal: space.lg },
  list: { paddingHorizontal: space.lg, gap: space.md },
  card: {
    height: CARD_H,
    borderRadius: radius.panel,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' },
  foot: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { fontFamily: fonts.semibold, fontSize: 17, color: '#FFFFFF' },
  text: { flex: 1, gap: 4 },
  name: { fontFamily: fonts.medium, fontSize: 18, lineHeight: 23, color: colors.ink },
  addrRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  addr: { ...type.caption, color: colors.body, flex: 1 },
});
