import Svg, { Circle, Path, Rect } from 'react-native-svg';

type MarkProps = { size?: number; color?: string };

/** Monochrome Facebook "f" (lucide has no brand icons). */
export function FacebookMark({ size = 20, color = '#fff' }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M14 22v-9h3l.5-3.5H14V7.4c0-1 .3-1.7 1.8-1.7h1.8V2.6C17.3 2.5 16.2 2.4 15 2.4c-2.6 0-4.4 1.6-4.4 4.5v2.6H7.5V13h3.1v9H14z"
      />
    </Svg>
  );
}

/** Monochrome Instagram glyph. */
export function InstagramMark({ size = 20, color = '#fff' }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="3" y="3" width="18" height="18" rx="5" stroke={color} strokeWidth={1.75} />
      <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={1.75} />
      <Circle cx="17.2" cy="6.8" r="1.1" fill={color} />
    </Svg>
  );
}
