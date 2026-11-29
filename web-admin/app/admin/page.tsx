import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HourlyChart } from '@/components/charts/HourlyChart';
import { BranchPills } from '@/components/dashboard/BranchPills';
import { Delta } from '@/components/dashboard/Delta';
import { PosterCluster } from '@/components/dashboard/PosterCluster';
import { UpcomingSessions } from '@/components/dashboard/UpcomingSessions';
import { IconPercent, IconRefund, IconTicket, IconTrend } from '@/components/icons';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Poster } from '@/components/ui/Poster';
import { getBranches, getDashboard, getShowtimes, safely } from '@/lib/admin-data';
import { count, dayPrefix, pct, todayUb } from '@/lib/format';
import { hueFor } from '@/lib/hues';
import { isUuid } from '@/lib/ids';
import { formatMnt, formatUbTime } from '@/lib/shared';

export const metadata: Metadata = { title: 'Хяналтын самбар' };

type Props = { searchParams: Promise<{ branch?: string }> };

export default async function Dashboard({ searchParams }: Props) {
  const { branch } = await searchParams;
  const [branches, data, todayShows] = await Promise.all([
    safely(getBranches),
    safely(() => getDashboard(isUuid(branch) ? branch : undefined)),
    safely(() =>
      getShowtimes({
        from: todayUb(),
        to: todayUb(),
        branchId: isUuid(branch) ? branch : undefined,
      }),
    ),
  ]);
  const active = branches?.find((b) => b.id === branch)?.id;
  if (branch && branches && !active) redirect('/admin');
  const live = (todayShows?.items ?? []).filter((i) => i.status === 'scheduled');
  const seatsSold = live.reduce((n, i) => n + i.sold, 0);
  const seatsTotal = live.reduce((n, i) => n + i.capacity, 0);

  const pills = (branches ?? []).map((b) => ({ id: b.id, name: b.name, hue: hueFor(b.id) }));
  const header = (
    <PageHeader
      title="Хяналтын самбар"
      subtitle="Өнөөдрийн борлуулалт, дүүргэлт, дараагийн сеансууд"
    />
  );

  if (!data) {
    return (
      <>
        {header}
        <ErrorState message="Хяналтын самбарын мэдээллийг ачаалж чадсангүй." />
      </>
    );
  }

  const nowHour = Number(formatUbTime(new Date()).slice(0, 2));
  const maxFilm = Math.max(...data.topFilms.map((f) => f.revenue), 1);
  const today = todayUb();
  const quiet = data.today.tickets === 0;

  return (
    <>
      {header}
      {pills.length > 1 && (
        <div className="-mt-3 mb-5">
          <BranchPills branches={pills} active={active} base="/admin" />
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-labelledby="sales-h"
          className="highlight rounded-panel border border-hairline bg-raised p-5"
        >
          <div className="flex items-start gap-3">
            <IconTrend
              size={20}
              strokeWidth={1.75}
              className="mt-0.5 shrink-0 text-muted"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <h2 id="sales-h" className="text-sm text-muted">
                Өнөөдрийн борлуулалт
              </h2>
              <p className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.01em] text-ink tabular-nums">
                {formatMnt(data.today.revenue)}
              </p>
              <div className="mt-2">
                <Delta
                  now={data.today.revenue}
                  before={data.yesterday.revenue}
                  label="өчигдрийн нийт дүнтэй харьцуулахад"
                />
              </div>
            </div>
            {data.topFilms.length > 0 && (
              <PosterCluster films={data.topFilms} className="-my-1 hidden shrink-0 sm:block" />
            )}
          </div>
          <div className="mt-5">
            <HourlyChart hours={data.hourlySales} nowHour={nowHour} />
            {quiet && (
              <p className="mt-1 text-center text-[13px] text-muted">
                Өнөөдөр тасалбар хараахан зарагдаагүй байна.
              </p>
            )}
          </div>
        </section>

        <section
          aria-label="Өнөөдрийн үзүүлэлт"
          className="highlight divide-y divide-hairline rounded-panel border border-hairline bg-raised"
        >
          <Stat
            icon={<IconTicket size={20} strokeWidth={1.75} />}
            label="Өнөөдөр зарагдсан тасалбар"
            value={count(data.today.tickets)}
            foot={
              <Delta
                now={data.today.tickets}
                before={data.yesterday.tickets}
                label="өчигдөртэй харьцуулахад"
              />
            }
          />
          <Stat
            icon={<IconPercent size={20} strokeWidth={1.75} />}
            label="Өнөөдрийн сеансын дүүргэлт"
            value={pct(data.today.occupancy)}
            foot={
              <div className="mt-1">
                <div className="h-1.5 overflow-hidden rounded-full bg-fill">
                  <div
                    className="h-full rounded-full bg-hue-indigo"
                    style={{ width: `${Math.min(100, Math.round(data.today.occupancy * 100))}%` }}
                  />
                </div>
                <p className="mt-1.5 text-[13px] text-muted tabular-nums">
                  {count(seatsSold)} / {count(seatsTotal)} суудал · өчигдөр{' '}
                  {pct(data.yesterday.occupancy)}
                </p>
              </div>
            }
          />
          <Stat
            icon={<IconRefund size={20} strokeWidth={1.75} />}
            label="Өнөөдрийн буцаалт"
            value={count(data.refundsToday.count)}
            foot={
              <span className="text-[13px] text-muted">
                {data.refundsToday.count === 0
                  ? 'Буцаалт хийгдээгүй'
                  : `Нийт ${formatMnt(data.refundsToday.amount)}`}
              </span>
            }
          />
        </section>
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section
          aria-labelledby="top-h"
          className="highlight rounded-panel border border-hairline bg-raised p-5"
        >
          <h2 id="top-h" className="mb-4 text-[15px] font-semibold text-ink">
            Өнөөдрийн шилдэг кино
          </h2>
          {data.topFilms.length === 0 ? (
            <Empty title="Өнөөдөр борлуулалт алга">Тасалбар зарагдахад эндээс харагдана.</Empty>
          ) : (
            <ol className="space-y-3.5">
              {data.topFilms.map((f, i) => (
                <li key={f.movieId} className="flex items-center gap-3">
                  <span className="w-4 text-center text-[13px] text-muted tabular-nums">
                    {i + 1}
                  </span>
                  <Poster
                    src={f.posterUrl}
                    title={f.title}
                    tone={f.tone}
                    className="h-[60px] w-10"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-medium text-ink">{f.title}</p>
                      <p className="shrink-0 text-sm text-ink tabular-nums">
                        {formatMnt(f.revenue)}
                      </p>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-fill">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(f.revenue / maxFilm) * 100}%`, background: f.tone }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted">{count(f.tickets)} тасалбар</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section
          aria-labelledby="up-h"
          className="highlight rounded-panel border border-hairline bg-raised p-5"
        >
          <UpcomingSessions
            rows={data.upcoming.map((u) => ({
              id: u.id,
              time: formatUbTime(u.startsAt),
              day: dayPrefix(u.startsAt, today) || null,
              title: u.movieTitle,
              hall: u.hallName,
              branch: u.branchName,
              sold: u.sold,
              capacity: u.capacity,
            }))}
          >
            <Empty title="Удахгүй эхлэх сеанс алга">
              <Link href="/admin/schedule" className="text-ink underline underline-offset-2">
                Хуваарьт сеанс нэмэх
              </Link>
            </Empty>
          </UpcomingSessions>
        </section>
      </div>
    </>
  );
}

function Stat({
  icon,
  label,
  value,
  foot,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  foot: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 p-4">
      <span aria-hidden className="mt-0.5 flex shrink-0 text-muted">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-0.5 text-[26px] font-semibold leading-tight text-ink tabular-nums">
          {value}
        </p>
        <div className="mt-0.5">{foot}</div>
      </div>
    </div>
  );
}
