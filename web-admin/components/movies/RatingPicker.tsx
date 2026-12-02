'use client';

import { RadioGroup } from 'radix-ui';
import { useId } from 'react';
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
  const labelId = useId();
  return (
    <div>
      <span id={labelId} className="mb-1.5 block text-[13px] font-medium text-body">
        Насны ангилал
      </span>
      <RadioGroup.Root
        aria-labelledby={labelId}
        value={value}
        onValueChange={(r) => onChange(r as AgeRating)}
        orientation="horizontal"
        className="grid h-11 grid-cols-5 gap-0.5 rounded-card bg-fill p-0.5"
      >
        {AGE_RATINGS.map((r) => (
          <RadioGroup.Item
            key={r}
            value={r}
            className="flex items-center justify-center rounded-tile text-muted outline-none transition-colors hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:bg-thumb data-[state=checked]:text-ink data-[state=checked]:shadow-sm"
          >
            <RatingBadge rating={r} />
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      <p className="mt-1.5 text-xs text-muted">
        {value ? AGE_RATING_NOTE[value] : 'Аль нэгийг сонгоно уу'}
      </p>
    </div>
  );
}
