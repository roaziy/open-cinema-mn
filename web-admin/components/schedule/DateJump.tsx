'use client';

import { useRouter } from 'next/navigation';
import { DatePicker } from '@/components/ui/Inputs';

/** Jump to any day: the date lives in the URL, so a change is just a navigation. */
export function DateJump({
  date,
  branch,
  base = '/admin/schedule',
  extra = '',
}: {
  date: string;
  branch?: string;
  base?: string;
  /** Other query parameters to keep, already encoded (`result=admitted`). */
  extra?: string;
}) {
  const router = useRouter();
  return (
    <DatePicker
      aria-label="Огноо сонгох"
      value={date}
      onChange={(v) =>
        router.push(
          `${base}?date=${v}${branch ? `&branch=${branch}` : ''}${extra ? `&${extra}` : ''}`,
        )
      }
      className="h-10 w-auto gap-3 rounded-none border-0 border-x border-hairline px-3 text-sm has-[>svg]:px-3"
    />
  );
}
