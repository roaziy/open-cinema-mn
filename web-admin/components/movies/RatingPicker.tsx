'use client';

import { RatingBadge } from '@/components/ui/RatingBadge';
import { AGE_RATING_NOTE, AGE_RATINGS, type AgeRating } from '@/lib/shared';

/** The five MPA ratings as one radio group; what the chosen one allows is spelled out below. */
export function RatingPicker({
  value,
  onChange,
}: {
  value: AgeRating | '';
  onChange: (rating: AgeRating) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-[13px] font-medium text-body">Насны ангилал</legend>
      <div className="grid h-11 grid-cols-5 gap-0.5 rounded-card border border-hairline bg-canvas p-0.5">
        {AGE_RATINGS.map((r) => (
          <label
            key={r}
            className="flex cursor-pointer items-center justify-center rounded-[8px] text-muted transition-colors hover:text-ink has-checked:bg-fill has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-action"
          >
            <input
              type="radio"
              name="age-rating"
              value={r}
              checked={value === r}
              onChange={() => onChange(r)}
              className="sr-only"
            />
            <RatingBadge rating={r} />
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {value ? AGE_RATING_NOTE[value] : 'Аль нэгийг сонгоно уу'}
      </p>
    </fieldset>
  );
}
