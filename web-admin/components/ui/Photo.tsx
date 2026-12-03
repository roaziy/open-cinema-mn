import type { ComponentType } from 'react';
import { IconBuilding, type IconProps } from '@/components/icons';
import { HUES, hueFor } from '@/lib/hues';

/**
 * An uploaded photo (a branch's building, a hall), cropped to fill; without one, a quiet stand-in
 * in the item's identity hue (never a stock picture). Decorative: the name is always next to it.
 */
export function Photo({
  of,
  icon: Icon = IconBuilding,
  className = '',
}: {
  of: { id: string; imageUrl: string | null };
  icon?: ComponentType<IconProps>;
  className?: string;
}) {
  if (of.imageUrl) {
    // biome-ignore lint/performance/noImgElement: arbitrary storage host
    return <img src={of.imageUrl} alt="" className={`object-cover ${className}`} />;
  }
  const hue = HUES[hueFor(of.id)];
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center ${className}`}
      style={{ background: `${hue}1f`, color: hue }}
    >
      <Icon size={28} strokeWidth={1.5} />
    </div>
  );
}
