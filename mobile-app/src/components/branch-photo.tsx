import { Image } from 'expo-image';
import { Building2 } from 'lucide-react-native';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { mediaUrl } from '@/lib/http';
import type { Branch } from '@/shared';
import { hueFor } from '@/theme/tokens';

/**
 * The branch's building photo, cropped to fill; without one, a quiet stand-in in the branch's
 * identity hue with a building glyph (never a stock picture). Give it a size and corner radius.
 */
export function BranchPhoto({
  branch,
  style,
  iconSize = 22,
  iconInset = 0,
}: {
  branch: Pick<Branch, 'id' | 'imageUrl'>;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
  /** Room kept free at the foot for text laid over it: the glyph centres above it. */
  iconInset?: number;
}) {
  const hue = hueFor(branch.id);
  return (
    <View style={[styles.box, style]} accessibilityElementsHidden>
      {branch.imageUrl ? (
        <Image
          source={mediaUrl(branch.imageUrl)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
        />
      ) : (
        <View style={[styles.stand, { backgroundColor: `${hue}26`, paddingBottom: iconInset }]}>
          <Building2 size={iconSize} color={hue} strokeWidth={1.75} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderCurve: 'continuous' },
  stand: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
