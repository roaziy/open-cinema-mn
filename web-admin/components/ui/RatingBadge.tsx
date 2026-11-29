import type { AgeRating } from '@/lib/shared';

/**
 * An MPA rating the way the apps print it: the letters in a heavy serif inside an outlined box,
 * drawn in type (no rating-board artwork). Takes the text colour around it.
 */
export function RatingBadge({ rating }: { rating: AgeRating }) {
  return (
    <span
      className="inline-flex h-[18px] min-w-7 shrink-0 items-center justify-center rounded-[5px] border-[1.5px] border-current/35 px-1.5 font-black text-[11px] leading-none tracking-[0.02em]"
      style={{ fontFamily: 'ui-serif, "New York", Georgia, "Times New Roman", serif' }}
    >
      {rating}
    </span>
  );
}
