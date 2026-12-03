import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BranchPills } from '@/components/dashboard/BranchPills';
import { IconClose } from '@/components/icons';
import { ResultPills } from '@/components/scans/ResultPills';
import { ScanTable } from '@/components/scans/ScanTable';
import { DayNav } from '@/components/schedule/DayNav';
import { AutoRefresh } from '@/components/staff/AutoRefresh';
import { TodayList } from '@/components/staff/TodayList';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getDayShows, getScans, safely } from '@/lib/admin-data';
import { addDays, businessToday, clockUb, count, dayMonth, isDate, weekdayMn } from '@/lib/format';
import { isUuid } from '@/lib/ids';
import { ScanResultCodeSchema } from '@/lib/shared';

export const metadata: Metadata = { title: 'Ирц' };

type Props = {
  searchParams: Promise<{
    branch?: string;
    date?: string;
    result?: string;
    showtime?: string;
    cursor?: string;
  }>;
};

const query = (params: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  return p.toString();
};

export default async function ScansPage({ searchParams }: Props) {
  const q = await searchParams;
  const now = Date.now();
  const today = businessToday(new Date(now));
  const date = isDate(q.date) ? q.date : today;
  const branchId = isUuid(q.branch) ? q.branch : undefined;
  const parsed = ScanResultCodeSchema.safeParse(q.result);
  const result = parsed.success ? parsed.data : undefined;
  const showtimeId = isUuid(q.showtime) ? q.showtime : undefined;
  const [branches, shows, page] = await Promise.all([
    safely(getBranches),
    safely(() => getDayShows({ date, branchId })),
    safely(() =>
      getScans({
        branchId,
        date,
        showtimeId,
        result,
        cursor: q.cursor && q.cursor.length <= 200 ? q.cursor : undefined,
      }),
    ),
  ]);
  const active = branches?.find((b) => b.id === q.branch)?.id;
  if (q.branch && branches && !active) redirect('/admin/scans');

  const pills = (branches ?? []).map((b) => ({ id: b.id, name: b.name }));
  const nextHref = (cursor: string) =>
    `/admin/scans?${query({ branch: active, date, result, showtime: showtimeId, cursor })}`;
  const filtered = shows?.find((r) => r.id === showtimeId);
  const dayHref = (d: string) =>
    `/admin/scans?${query({ branch: active, date: d, result, showtime: showtimeId })}`;
  const sold = shows?.reduce((n, r) => n + r.sold, 0) ?? 0;
  const admitted = shows?.reduce((n, r) => n + r.admitted, 0) ?? 0;
  // Branch headings only when several branches are on the page.
  const groups = (branches ?? [])
    .map((b) => ({ ...b, rows: shows?.filter((r) => r.branchId === b.id) ?? [] }))
    .filter((g) => g.rows.length > 0);

  return (
    <>
      {date === today && <AutoRefresh seconds={15} />}
      <PageHeader
        title="Ирц"
        subtitle={`${weekdayMn(date)}, ${dayMonth(date)}${date === today ? ' · өнөөдөр' : ''}${shows?.length ? ` · ${shows.length} үзвэр · ${count(admitted)} / ${count(sold)} орсон` : ''}`}
        action={
          <DayNav
            date={date}
            branch={active}
            base="/admin/scans"
            extra={query({ result, showtime: showtimeId })}
            prevHref={dayHref(addDays(date, -1))}
            nextHref={dayHref(addDays(date, 1))}
          />
        }
      >
        <div className="flex flex-col gap-3">
          {pills.length > 1 && (
            <BranchPills
              branches={pills}
              active={active}
              base="/admin/scans"
              extra={query({ date, result, showtime: showtimeId })}
            />
          )}
        </div>
      </PageHeader>

      <section aria-labelledby="shows" className="mb-10">
        <h2 id="shows" className="mb-3 text-[15px] font-semibold text-ink">
          Үзвэр
        </h2>
        {!shows ? (
          <ErrorState message="Үзвэрүүдийг ачаалж чадсангүй." />
        ) : shows.length === 0 ? (
          <Empty title="Энэ өдөр үзвэр алга">
            <Link
              href={`/admin/schedule?${query({ date, branch: active })}`}
              className={buttonClass('secondary', 'sm')}
            >
              Хуваарь нээх
            </Link>
          </Empty>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((g) => (
              <div key={g.id}>
                {groups.length > 1 && (
                  <h3 className="mb-2.5 text-[13px] font-medium text-muted">{g.name}</h3>
                )}
                <TodayList
                  className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3"
                  rows={g.rows}
                  // Other days get no "letting in now" or "over" marks.
                  now={date === today ? now : 0}
                  scansHref={(r) =>
                    `/admin/scans?${query({ branch: active, date, result, showtime: r.id })}#reads`
                  }
                />
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="reads-title" id="reads" className="scroll-mt-6">
        <h2 id="reads-title" className="mb-3 text-[15px] font-semibold text-ink">
          Уншилт
        </h2>
        <div className="mb-4 flex flex-col gap-3">
          <ResultPills active={result} params={{ branch: active, date, showtime: showtimeId }} />
          {showtimeId && (
            <div>
              <Link
                href={`/admin/scans?${query({ branch: active, date, result })}#reads`}
                aria-label="Үзвэрийн шүүлтүүрийг арилгах"
                className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full border border-action/40 bg-action/10 px-3 text-[13px] font-medium text-ink"
              >
                {filtered ? `${clockUb(filtered.startsAt)} · ${filtered.movieTitle}` : 'Нэг үзвэр'}
                <IconClose size={12} aria-hidden />
              </Link>
            </div>
          )}
        </div>
        {!page ? (
          <ErrorState message="Уншилтыг ачаалж чадсангүй." />
        ) : page.items.length === 0 ? (
          <Empty title="Энэ өдөр уншилт байхгүй">
            Шүүлтүүрээ өөрчилж эсвэл өөр өдөр сонгоно уу.
          </Empty>
        ) : (
          <>
            <ScanTable items={page.items} />
            {page.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Link href={nextHref(page.nextCursor)} className={buttonClass('secondary')}>
                  Цааш харах
                </Link>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
