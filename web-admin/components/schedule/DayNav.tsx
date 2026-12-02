import Link from 'next/link';
import { IconChevronLeft, IconChevronRight } from '@/components/icons';
import { DateJump } from './DateJump';

/** Previous day, a date picker and next day as one 40px segmented control. */
export function DayNav({
  date,
  prevHref,
  nextHref,
  branch,
  base,
  extra,
}: {
  date: string;
  prevHref: string;
  nextHref: string;
  branch?: string;
  base?: string;
  extra?: string;
}) {
  const arrow =
    'focus-ring grid w-10 place-items-center text-body transition-colors hover:bg-fill hover:text-ink';
  return (
    <div className="inline-flex h-10 items-stretch overflow-hidden rounded-card border border-hairline bg-raised">
      <Link href={prevHref} aria-label="Өмнөх өдөр" className={arrow}>
        <IconChevronLeft size={16} aria-hidden />
      </Link>
      <DateJump date={date} branch={branch} base={base} extra={extra} />
      <Link href={nextHref} aria-label="Дараах өдөр" className={arrow}>
        <IconChevronRight size={16} aria-hidden />
      </Link>
    </div>
  );
}
