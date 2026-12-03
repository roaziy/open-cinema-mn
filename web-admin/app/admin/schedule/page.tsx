import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BranchPills } from '@/components/dashboard/BranchPills';
import { DayNav } from '@/components/schedule/DayNav';
import { ScheduleView } from '@/components/schedule/ScheduleView';
import { ErrorState } from '@/components/ui/ErrorState';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getHalls, getMovies, getShowtimes, safely } from '@/lib/admin-data';
import { addDays, businessToday, dayMonth, isDate, weekdayMn } from '@/lib/format';
import { isUuid } from '@/lib/ids';

export const metadata: Metadata = { title: 'Үзвэр' };

type Props = { searchParams: Promise<{ date?: string; branch?: string }> };

export default async function SchedulePage({ searchParams }: Props) {
  const sp = await searchParams;
  const today = businessToday();
  const badDate = sp.date !== undefined && !isDate(sp.date);
  const date = isDate(sp.date) ? sp.date : today;
  const wanted = isUuid(sp.branch) ? sp.branch : undefined;

  const [branches, halls, showtimes, movies] = await Promise.all([
    safely(getBranches),
    safely(() => getHalls(wanted)),
    safely(() => getShowtimes({ from: date, to: date, branchId: wanted })),
    safely(getMovies),
  ]);
  const branchId = branches?.find((b) => b.id === wanted)?.id;
  if (sp.branch && branches && !branchId) redirect(`/admin/schedule?date=${date}`);

  const href = (d: string) => {
    const p = new URLSearchParams({ date: d });
    if (branchId) p.set('branch', branchId);
    return `/admin/schedule?${p}`;
  };

  const heading = `${dayMonth(date)}, ${weekdayMn(date)}${date === today ? ' · өнөөдөр' : ''}`;
  const nav = (
    <DayNav
      date={date}
      branch={branchId}
      prevHref={href(addDays(date, -1))}
      nextHref={href(addDays(date, 1))}
    />
  );

  if (!branches || !halls || !showtimes || !movies) {
    return (
      <>
        <PageHeader title="Үзвэр" subtitle={heading} action={nav} />
        <ErrorState message="Хуваарийг ачаалж чадсангүй." />
      </>
    );
  }

  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  // A retired hall still shows on a day it had showings, so past days keep what ran.
  const busy = new Set(showtimes.items.map((s) => s.hallId));
  const rows = halls
    .filter((h) => !h.retired || busy.has(h.id))
    .map((h) => ({
      id: h.id,
      name: h.name,
      branchId: h.branchId,
      branchName: branchName.get(h.branchId) ?? '',
      retired: h.retired,
    }))
    .sort(
      (a, b) =>
        a.branchName.localeCompare(b.branchName, 'mn') || a.name.localeCompare(b.name, 'mn'),
    );

  return (
    <ScheduleView
      heading={heading}
      nav={nav}
      filters={
        branches.length > 1 && (
          <BranchPills
            branches={branches.map((b) => ({ id: b.id, name: b.name }))}
            active={branchId}
            base="/admin/schedule"
            extra={`date=${date}`}
          />
        )
      }
      notice={
        badDate && <Notice>Огнооны хэлбэр буруу байна. Өнөөдрийн хуваарийг харуулж байна.</Notice>
      }
      date={date}
      isToday={date === today}
      nowMs={Date.now()}
      halls={rows}
      showtimes={showtimes.items}
      movies={movies}
      truncated={showtimes.truncated}
    />
  );
}
