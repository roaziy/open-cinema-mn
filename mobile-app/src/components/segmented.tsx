import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { type } from '@/theme/type';
import { Pressable } from './pressable';

/** The app's one segmented control: 36pt pill track with a raised thumb. */
export function Segmented<K extends string>({
  items,
  value,
  onChange,
  feedback,
}: {
  items: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  feedback?: boolean;
}) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {items.map((item) => {
        const on = item.key === value;
        return (
          <Pressable
            key={item.key}
            feedback={feedback}
            style={[styles.item, on && styles.on]}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.text, on && styles.textOn]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.track,
    borderRadius: radius.pill,
    padding: 3,
  },
  item: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  on: { backgroundColor: colors.thumb, boxShadow: '0 1px 2px rgba(0,0,0,0.3)' },
  text: { ...type.bodyMedium, color: colors.muted },
  textOn: { color: colors.ink },
});
