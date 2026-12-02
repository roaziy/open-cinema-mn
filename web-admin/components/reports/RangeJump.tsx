'use client';

import { useRouter } from 'next/navigation';
import { DateRangePicker, type RangePreset } from '@/components/ui/Pickers';

/** The report's days: the range lives in the URL, so a pick is just a navigation. */
export function RangeJump({
  from,
  to,
  presets,
  max,
  params,
}: {
  from: string;
  to: string;
  presets: RangePreset[];
  max: string;
  /** Other query parameters to keep, already encoded (`view=day&branch=…`). */
  params: string;
}) {
  const router = useRouter();
  return (
    <DateRangePicker
      aria-label="Хугацаа сонгох"
      from={from}
      to={to}
      presets={presets}
      max={max}
      onChange={(f, t) => router.push(`/admin/reports?from=${f}&to=${t}&${params}`)}
      className="h-10 w-auto gap-3 px-3 text-sm has-[>svg]:px-3"
    />
  );
}
