import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HourlyChart } from '@/components/charts/HourlyChart';
import { BranchPills } from '@/components/dashboard/BranchPills';
import { Delta } from '@/components/dashboard/Delta';
import { Hero, type HeroTile } from '@/components/dashboard/Hero';
import { type LiveScan, LiveStrip } from '@/components/dashboard/LiveStrip';
import { PosterCluster } from '@/components/dashboard/PosterCluster';
import { UpcomingSessions } from '@/components/dashboard/UpcomingSessions';
import { IconPercent, IconRefund, IconTicket, IconWallet } from '@/components/icons';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Poster } from '@/components/ui/Poster';
import {
  getBranches,
  getDashboard,
  getMovies,
  getScans,
  getShowtimes,
  safely,
} from '@/lib/admin-data';
import {
  businessToday,
  clockUb,
  count,
  dayMonth,
  dayPrefix,
  pct,
  todayUb,
  weekdayMn,
} from '@/lib/format';
import { isUuid } from '@/lib/ids';
import { RESULT_TITLES, RESULT_TONES } from '@/lib/scan/card';
import { getUser } from '@/lib/session';
import { formatMnt, formatUbTime } from '@/lib/shared';

export const metadata: Metadata = { title: 'Хяналтын самбар' };

type Props = { searchParams: Promise<{ branch?: string }> };

export default async function Dashboard({ searchParams }: Props) {
  const { branch } = await searchParams;
  const branchId = isUuid(branch) ? branch : undefined;
  const day = businessToday();
  const [user, branches, data, todayShows, movies, scans] = await Promise.all([
    getUser(),
    safely(getBranches),
    safely(() => getDashboard(branchId)),
    safely(() => getShowtimes({ from: todayUb(), to: todayUb(), branchId })),
    safely(getMovies),
    safely(() => getScans({ date: day, branchId })),
  ]);
  const active = branches?.find((b) => b.id === branch)?.id;
  if (branch && branches && !active) redirect('/admin');

  if (!data) {
    return (
      <>
        <PageHeader title="Хяналтын самбар" />
        <ErrorState message="Хяналтын самбарын мэдээллийг ачаалж чадсангүй." />
      </>
    );
  }

  const live = (todayShows?.items ?? []).filter((i) => i.status === 'scheduled');
  const seatsSold = live.reduce((n, i) => n + i.sold, 0);
  const seatsTotal = live.reduce((n, i) => n + i.capacity, 0);
  const nowShowing = (movies ?? []).filter((m) => m.status === 'now');
  const rank = new Map(data.topFilms.map((f, i) => [f.movieId, i]));
  const art = [...nowShowing]
    .sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99))
    .map((m) => ({ id: m.id, title: m.title, posterUrl: m.posterUrl }));

  const name = user.name ?? user.email ?? 'Админ';
  const first = name.includes('@') ? name : (name.split(' ')[0] ?? name);
  const today = todayUb();
  const branchName = branches?.find((b) => b.id === active)?.name;
  const subtitle = [
    `${weekdayMn(day)}, ${dayMonth(day)}`,
    branchName,
    nowShowing.length > 0 ? `${nowShowing.length} кино гарч байна` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const tiles: HeroTile[] = [
    {
      label: 'Борлуулалт',
      value: formatMnt(data.today.revenue),
      icon: <IconWallet size={16} />,
      tone: 'money',
      foot: <Delta now={data.today.revenue} before={data.yesterday.revenue} label="өчигдрөөс" />,
    },
    {
      label: 'Тасалбар',
      value: count(data.today.tickets),
      icon: <IconTicket size={16} />,
      tone: 'plain',
      foot: <Delta now={data.today.tickets} before={data.yesterday.tickets} label="өчигдрөөс" />,
    },
    {
      label: 'Дүүргэлт',
      value: pct(data.today.occupancy),
      icon: <IconPercent size={16} />,
      tone: 'plain',
      foot: (
        <span className="tabular-nums">
          {count(seatsSold)} / {count(seatsTotal)} суудал
        </span>
      ),
    },
    {
      label: 'Буцаалт',
      value: count(data.refundsToday.count),
      icon: <IconRefund size={16} />,
      tone: data.refundsToday.count > 0 ? 'loss' : 'plain',
      foot:
        data.refundsToday.count === 0
          ? 'Буцаалт хийгдээгүй'
          : `Нийт ${formatMnt(data.refundsToday.amount)}`,
    },
  ];

  const feed: LiveScan[] = (scans?.items ?? []).slice(0, 20).map((s) => ({
    id: s.id,
    time: clockUb(s.at),
    title: s.ticket?.movieTitle ?? 'Билет олдсонгүй',
    detail: [s.ticket && `${s.ticket.hallName} · ${s.ticket.seatCode}`, s.branchName, s.staffName]
      .filter(Boolean)
      .join(' · '),
    label: RESULT_TITLES[s.result],
    tone: RESULT_TONES[s.result],
  }));

  const maxFilm = Math.max(...data.topFilms.map((f) => f.revenue), 1);
  const nowHour = Number(formatUbTime(new Date()).slice(0, 2));
  const pills = (branches ?? []).map((b) => ({ id: b.id, name: b.name }));

  return (
    <div className="flex flex-col gap-5">
      <Hero title={`Сайн байна уу, ${first}`} subtitle={subtitle} art={art} tiles={tiles}>
        {pills.length > 1 && <BranchPills branches={pills} active={active} base="/admin" />}
      </Hero>

      <LiveStrip
        scans={feed}
        href={`/admin/scans?${new URLSearchParams({ date: day, ...(active ? { branch: active } : {}) })}#reads`}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section
          aria-labelledby="sales-h"
          className="highlight rounded-panel border border-hairline bg-raised p-5 sm:p-6"
        >
          <h2 id="sales-h" className="text-[15px] font-semibold text-ink">
            Цаг тутмын борлуулалт
          </h2>
          {data.today.tickets === 0 ? (
            <Empty bare title="Өнөөдөр тасалбар зарагдаагүй байна">
              Эхний борлуулалт орж ирэхэд цаг бүрээр нь энд харагдана.
            </Empty>
          ) : (
            <>
              <p className="mt-0.5 text-[13px] text-muted">
                Багана дээр заагаад тухайн цагийн дүнг харна.
              </p>
              <div className="mt-5">
                <HourlyChart hours={data.hourlySales} nowHour={nowHour} />
              </div>
            </>
          )}
        </section>

        <section
          aria-labelledby="top-h"
          className="highlight rounded-panel border border-hairline bg-raised p-5 sm:p-6"
        >
          <h2 id="top-h" className="text-[15px] font-semibold text-ink">
            Өнөөдрийн шилдэг кино
          </h2>
          {data.topFilms.length === 0 ? (
            <Empty bare title="Өнөөдөр борлуулалт алга">
              Тасалбар зарагдахад кинонууд энд эрэмбэлэгдэнэ.
            </Empty>
          ) : (
            <>
              <PosterCluster films={data.topFilms} className="mx-auto mt-3 hidden sm:block" />
              <ol className="mt-4 space-y-3">
                {data.topFilms.map((f, i) => (
                  <li key={f.movieId} className="flex items-center gap-3">
                    <span className="w-4 text-center text-[13px] text-muted tabular-nums">
                      {i + 1}
                    </span>
                    <Poster
                      src={f.posterUrl}
                      title={f.title}
                      tone={f.tone}
                      className="h-[54px] w-9"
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
                          className="h-full rounded-full bg-hue-green"
                          style={{ width: `${(f.revenue / maxFilm) * 100}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted">{count(f.tickets)} тасалбар</p>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>

      <section
        aria-labelledby="up-h"
        className="highlight rounded-panel border border-hairline bg-raised p-5 sm:p-6"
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
          <Empty bare title="Удахгүй эхлэх үзвэр алга">
            <Link href="/admin/schedule" className="text-ink underline underline-offset-2">
              Хуваарьт үзвэр нэмэх
            </Link>
          </Empty>
        </UpcomingSessions>
      </section>
    </div>
  );
}
