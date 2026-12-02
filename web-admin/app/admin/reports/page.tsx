import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DayBars } from '@/components/charts/DayBars';
import { BranchPills } from '@/components/dashboard/BranchPills';
import { RangeJump } from '@/components/reports/RangeJump';
import { RankedBars } from '@/components/reports/RankedBars';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { Tabs } from '@/components/ui/Tabs';
import { getBranches, getReport, safely } from '@/lib/admin-data';
import { addDays, count, dayMonth, isDate, pct, todayUb, weekdayMn } from '@/lib/format';
import { isUuid } from '@/lib/ids';
import { formatMnt } from '@/lib/shared';

export const metadata: Metadata = { title: 'Тайлан' };

type Props = {
  searchParams: Promise<{ from?: string; to?: string; branch?: string; view?: string }>;
};

const VIEWS = [
  { key: 'day', label: 'Өдрөөр' },
  { key: 'movie', label: 'Киногоор' },
  { key: 'hall', label: 'Танхимаар' },
] as const;

const MAX_DAYS = 366;

const spanDays = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

export default async function ReportsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const today = todayUb();
  const badDate =
    (sp.from !== undefined && !isDate(sp.from)) || (sp.to !== undefined && !isDate(sp.to));
  let from = isDate(sp.from) ? sp.from : addDays(today, -6);
  let to = isDate(sp.to) ? sp.to : today;
  if (from > to) [from, to] = [to, from];
  const tooLong = spanDays(from, to) > MAX_DAYS;
  const view = VIEWS.find((v) => v.key === sp.view)?.key ?? 'day';
  const wanted = isUuid(sp.branch) ? sp.branch : undefined;

  const [branches, report] = await Promise.all([
    safely(getBranches),
    tooLong ? Promise.resolve(null) : safely(() => getReport({ from, to, branchId: wanted })),
  ]);
  const branchId = branches?.find((b) => b.id === wanted)?.id;
  if (sp.branch && branches && !branchId)
    redirect(`/admin/reports?from=${from}&to=${to}&view=${view}`);

  const url = (o: { from?: string; to?: string; view?: string }) => {
    const p = new URLSearchParams({ from: o.from ?? from, to: o.to ?? to, view: o.view ?? view });
    if (branchId) p.set('branch', branchId);
    return `/admin/reports?${p}`;
  };
  const monthStart = `${today.slice(0, 8)}01`;
  const presets = [
    { label: 'Сүүлийн 7 хоног', from: addDays(today, -6), to: today },
    { label: 'Сүүлийн 30 хоног', from: addDays(today, -29), to: today },
    { label: 'Энэ сар', from: monthStart, to: today },
  ];
  const preset = presets.find((p) => p.from === from && p.to === to);

  return (
    <>
      <PageHeader
        title="Борлуулалт, дүүргэлт"
        subtitle={`${preset?.label ?? `${dayMonth(from)} – ${dayMonth(to)}`} · ${spanDays(from, to)} хоног`}
        action={
          <RangeJump
            from={from}
            to={to}
            presets={presets}
            max={today}
            params={new URLSearchParams({
              view,
              ...(branchId ? { branch: branchId } : {}),
            }).toString()}
          />
        }
      >
        {branches && branches.length > 1 && (
          <BranchPills
            branches={branches.map((b) => ({ id: b.id, name: b.name }))}
            active={branchId}
            base="/admin/reports"
            extra={`from=${from}&to=${to}&view=${view}`}
          />
        )}
      </PageHeader>
      {badDate && (
        <div className="mb-5">
          <Notice>Огнооны хэлбэр буруу байна. Боломжит огноогоор харуулж байна.</Notice>
        </div>
      )}

      {tooLong ? (
        <ErrorState message="Хугацаа хэт урт байна. Хамгийн ихдээ 366 хоногийг сонгоно уу." />
      ) : !report ? (
        <ErrorState message="Тайланг ачаалж чадсангүй." />
      ) : (
        <>
          <section
            aria-label="Нийт дүн"
            className="highlight grid divide-y divide-hairline rounded-panel border border-hairline bg-raised sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            {[
              ['Борлуулалт', formatMnt(report.totals.revenue)],
              ['Тасалбар', count(report.totals.tickets)],
              ['Суудлын дүүргэлт', pct(report.totals.occupancy)],
            ].map(([label, value]) => (
              <div key={label} className="p-5">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-1 text-[28px] font-semibold leading-tight text-ink tabular-nums">
                  {value}
                </p>
              </div>
            ))}
          </section>

          <section
            aria-label="Хөнгөлөлт"
            className="highlight mt-3 grid divide-y divide-hairline rounded-panel border border-hairline bg-raised sm:grid-cols-2 sm:divide-x sm:divide-y-0"
          >
            {[
              ['Купоны хөнгөлөлт', formatMnt(report.totals.couponDiscount)],
              ['Оноогоор төлсөн', formatMnt(report.totals.pointsRedeemed)],
            ].map(([label, value]) => (
              <div key={label} className="p-5">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-1 text-[28px] font-semibold leading-tight text-ink tabular-nums">
                  {value}
                </p>
              </div>
            ))}
          </section>

          <div className="mb-3 mt-6">
            <Tabs
              label="Харагдац"
              active={view}
              items={VIEWS.map((v) => ({ key: v.key, label: v.label, href: url({ view: v.key }) }))}
            />
          </div>

          <section className="highlight rounded-panel border border-hairline bg-raised p-5">
            {view === 'day' &&
              (report.byDay.length === 0 ? (
                <Empty title="Энэ хугацаанд мэдээлэл алга" />
              ) : (
                <>
                  <DayBars days={report.byDay} />
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-sm">
                      <thead>
                        <tr className="text-xs text-muted">
                          <th className="pb-2 font-medium">Өдөр</th>
                          <th className="pb-2 text-right font-medium">Тасалбар</th>
                          <th className="pb-2 text-right font-medium">Борлуулалт</th>
                          <th className="pb-2 text-right font-medium">Дүүргэлт</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        {[...report.byDay].reverse().map((d) => (
                          <tr key={d.date}>
                            <td className="py-2 text-ink">
                              {dayMonth(d.date)}{' '}
                              <span className="text-muted">{weekdayMn(d.date)}</span>
                            </td>
                            <td className="py-2 text-right text-body tabular-nums">
                              {count(d.tickets)}
                            </td>
                            <td className="py-2 text-right font-medium text-ink tabular-nums">
                              {formatMnt(d.revenue)}
                            </td>
                            <td className="py-2 text-right text-body tabular-nums">
                              {pct(d.occupancy)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ))}
            {view === 'movie' &&
              (report.byMovie.length === 0 ? (
                <Empty title="Энэ хугацаанд мэдээлэл алга" />
              ) : (
                <RankedBars
                  rows={[...report.byMovie]
                    .sort((a, b) => b.revenue - a.revenue)
                    .map((m) => ({
                      id: m.movieId,
                      label: m.title,
                      revenue: m.revenue,
                      tickets: m.tickets,
                      occupancy: m.occupancy,
                    }))}
                />
              ))}
            {view === 'hall' &&
              (report.byHall.length === 0 ? (
                <Empty title="Энэ хугацаанд мэдээлэл алга" />
              ) : (
                <RankedBars
                  rows={[...report.byHall]
                    .sort((a, b) => b.revenue - a.revenue)
                    .map((h) => ({
                      id: h.hallId,
                      label: h.hallName,
                      sub: h.branchName,
                      revenue: h.revenue,
                      tickets: h.tickets,
                      occupancy: h.occupancy,
                    }))}
                />
              ))}
          </section>
        </>
      )}
    </>
  );
}
