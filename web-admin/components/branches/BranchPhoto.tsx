import { IconBuilding } from '@/components/icons';
import { HUES, hueFor } from '@/lib/hues';
import type { Branch } from '@/lib/shared';

/**
 * The branch's building photo, cropped to fill; without one, a quiet stand-in in the branch's
 * identity hue (never a stock picture). Decorative: the branch name is always next to it.
 */
export function BranchPhoto({
  branch,
  className = '',
}: {
  branch: Pick<Branch, 'id' | 'imageUrl'>;
  className?: string;
}) {
  if (branch.imageUrl) {
    // biome-ignore lint/performance/noImgElement: arbitrary storage host
    return <img src={branch.imageUrl} alt="" className={`object-cover ${className}`} />;
  }
  const hue = HUES[hueFor(branch.id)];
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center ${className}`}
      style={{ background: `${hue}1f`, color: hue }}
    >
      <IconBuilding size={28} strokeWidth={1.5} />
    </div>
  );
}
