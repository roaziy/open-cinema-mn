'use client';

import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { IconPlus } from '@/components/icons';
import { BrandLogos } from '@/components/ui/BrandLogos';
import { Button } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { count, minutesIntoDay } from '@/lib/format';
import type { AdminMovie, AdminShowtime } from '@/lib/shared';
import { clickToStart, hourTicks, nowOffset, place, rangeFor } from '@/lib/timeline';
import { type DrawerTarget, type HallOption, ShowtimeDrawer } from './ShowtimeDrawer';

export type HallRow = HallOption & { branchId: string; retired: boolean };

const LABEL_W = 168;
const ROW_H = 68;
const MIN_TRACK = 920;
/** Below this width a chip keeps only its time line. */
const COMPACT_PX = 96;

export function ScheduleView({
  heading,
  nav,
  filters,
  notice,
  date,
  isToday,
  nowMs,
  halls,
  showtimes,
  movies,
  truncated,
}: {
  /** The page title's second line without the counts: "12-р сарын 3, Пүрэв · өнөөдөр". */
  heading: string;
  /** Day navigation; the "new showing" button goes after it in the header. */
  nav: ReactNode;
  filters?: ReactNode;
  notice?: ReactNode;
  date: string;
  isToday: boolean;
  nowMs: number;
  halls: HallRow[];
  showtimes: AdminShowtime[];
  movies: AdminMovie[];
  truncated: boolean;
}) {
  const [target, setTarget] = useState<DrawerTarget | null>(null);
  const [now, setNow] = useState(nowMs);
  useEffect(() => {
    if (!isToday) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [isToday]);

  const tone = useMemo(() => new Map(movies.map((m) => [m.id, m.tone])), [movies]);
  const items = useMemo(
    () =>
      showtimes.map((s) => ({
        s,
        startMin: minutesIntoDay(date, s.startsAt),
        endMin: minutesIntoDay(date, s.endsAt),
      })),
    [showtimes, date],
  );
  const range = useMemo(() => rangeFor(items), [items]);
  const ticks = hourTicks(range);
  const nowMin = isToday ? minutesIntoDay(date, new Date(now)) : -1;
  const nowLeft = isToday ? nowOffset(nowMin, range) : null;
  const live = items.filter((i) => i.s.status === 'scheduled');
  const sold = live.reduce((n, i) => n + i.s.sold, 0);
  const capacity = live.reduce((n, i) => n + i.s.capacity, 0);

  // New showings go to active halls only; the hall of the showing being edited stays so its
  // picker is not blank.
  const editingHall = target?.mode === 'edit' ? target.showtime.hallId : null;
  const pickable = useMemo(
    () => halls.filter((h) => !h.retired || h.id === editingHall),
    [halls, editingHall],
  );

  const byBranch = useMemo(() => {
    const map = new Map<string, { name: string; halls: HallRow[] }>();
    for (const h of halls) {
      const g = map.get(h.branchId) ?? { name: h.branchName, halls: [] };
      g.halls.push(h);
      map.set(h.branchId, g);
    }
    return [...map.values()];
  }, [halls]);

  function createAt(hallId: string, e: React.MouseEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const start = clickToStart(date, (e.clientX - rect.left) / rect.width, range);
    setTarget({ mode: 'create', hallId, ...start });
  }

  return (
    <>
      <PageHeader
        title="Үзвэр"
        subtitle={`${heading} · ${count(live.length)} үзвэр · ${count(sold)}/${count(capacity)} суудал`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {nav}
            <Button
              variant="primary"
              onClick={() => setTarget({ mode: 'create', date })}
              disabled={!halls.some((h) => !h.retired) || movies.length === 0}
            >
              <IconPlus size={16} aria-hidden />
              Шинэ үзвэр
            </Button>
          </div>
        }
      >
        {filters}
      </PageHeader>
      {notice && <div className="mb-5">{notice}</div>}
      {truncated && (
        <div className="mb-3">
          <Notice tone="warning">
            Үзвэр хэт олон тул зарим нь харагдахгүй байна. Салбараар шүүнэ үү.
          </Notice>
        </div>
      )}

      {halls.length === 0 ? (
        <Empty title="Танхим алга">Үзвэр товлохын өмнө салбар, танхим нэмнэ үү.</Empty>
      ) : (
        <div className="highlight overflow-x-auto rounded-panel border border-hairline bg-raised">
          <div style={{ minWidth: LABEL_W + MIN_TRACK }}>
            <div className="sticky top-0 z-20 flex border-b border-hairline bg-raised">
              <div style={{ width: LABEL_W }} className="shrink-0 px-4 py-2.5 text-xs text-muted">
                Танхим
              </div>
              <div className="relative mr-6 h-9 flex-1">
                {ticks.map((t) => (
                  <span
                    key={t.label}
                    className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs text-muted tabular-nums"
                    style={{ left: `${t.left}%` }}
                  >
                    {t.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative">
              {nowLeft !== null && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 z-10"
                  style={{ left: LABEL_W, right: 24 }}
                >
                  <div
                    className="absolute inset-y-0 w-px bg-action"
                    style={{ left: `${nowLeft}%` }}
                  >
                    <span className="absolute -top-px left-1/2 -translate-x-1/2 rounded-b-[6px] bg-action px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
                      {fmt(nowMin)}
                    </span>
                  </div>
                </div>
              )}
              {byBranch.map((g) => (
                <section key={g.name} aria-label={g.name}>
                  <div className="flex items-center gap-2 border-b border-hairline bg-fill/50 px-4 py-1.5 text-xs font-medium text-body">
                    {g.name}
                  </div>
                  {g.halls.map((h) => (
                    <div
                      key={h.id}
                      className="flex border-b border-hairline last:border-b-0"
                      style={{ height: ROW_H }}
                    >
                      <div
                        style={{ width: LABEL_W }}
                        className="flex shrink-0 items-center px-4 text-sm font-medium text-ink"
                      >
                        <span className="truncate">{h.name}</span>
                      </div>
                      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the "Шинэ үзвэр" button is the keyboard path */}
                      {/* biome-ignore lint/a11y/noStaticElementInteractions: click-to-create shortcut on the empty track */}
                      <div
                        className="relative flex-1 cursor-copy"
                        onClick={(e) => createAt(h.id, e)}
                      >
                        {ticks.map((t) => (
                          <span
                            key={t.label}
                            aria-hidden
                            className="pointer-events-none absolute inset-y-0 w-px bg-ink/[0.04]"
                            style={{ left: `${t.left}%` }}
                          />
                        ))}
                        {items
                          .filter((i) => i.s.hallId === h.id)
                          .map(({ s, startMin, endMin }) => {
                            const { left, width } = place({ startMin, endMin }, range);
                            const color = tone.get(s.movieId) ?? 'var(--action)';
                            const cancelled = s.status === 'cancelled';
                            const ended = isToday && endMin <= nowMin;
                            const ratio = s.capacity ? s.sold / s.capacity : 0;
                            const compact = (width / 100) * MIN_TRACK < COMPACT_PX;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => setTarget({ mode: 'edit', showtime: s })}
                                aria-label={chipLabel(s, fmt(startMin))}
                                className={`focus-ring absolute inset-y-2 overflow-hidden rounded-card border text-left transition-colors hover:border-ink/25 ${
                                  cancelled ? 'border-dashed border-ink/15' : 'border-ink/10'
                                } ${ended || cancelled ? 'opacity-50' : ''}`}
                                style={{
                                  left: `${left}%`,
                                  width: `${width}%`,
                                  minWidth: 64,
                                  background: cancelled
                                    ? 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--ink) 7%, transparent) 0 6px, transparent 6px 12px)'
                                    : `color-mix(in srgb, ${color} 18%, transparent)`,
                                }}
                                title={chipLabel(s, fmt(startMin))}
                              >
                                <span
                                  aria-hidden
                                  className="absolute inset-y-0 left-0 w-1"
                                  style={{ background: color }}
                                />
                                <span className="flex h-full flex-col justify-center gap-0.5 pl-3 pr-2">
                                  {!compact && (
                                    <span className="truncate text-[13px] font-medium leading-tight text-ink">
                                      {s.movieTitle}
                                    </span>
                                  )}
                                  <span className="truncate text-xs leading-tight text-body tabular-nums">
                                    {compact ? (
                                      fmt(startMin)
                                    ) : cancelled ? (
                                      'Цуцлагдсан'
                                    ) : (
                                      <>
                                        {fmt(startMin)} · {s.sold}/{s.capacity}
                                        {s.format === '3D' ? ' · 3D' : ''}{' '}
                                        <BrandLogos
                                          format={s.format}
                                          hallName={s.hallName}
                                          height={8}
                                        />
                                      </>
                                    )}
                                  </span>
                                </span>
                                {!cancelled && (
                                  <span
                                    aria-hidden
                                    className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-ink/25"
                                    style={{ transform: `scaleX(${ratio})` }}
                                  />
                                )}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
      )}
      <ShowtimeDrawer
        key={
          target
            ? target.mode === 'edit'
              ? target.showtime.id
              : `new-${target.hallId}-${target.time}`
            : 'closed'
        }
        target={target}
        movies={movies}
        halls={pickable}
        nowMs={now}
        onClose={() => setTarget(null)}
      />
    </>
  );
}

function fmt(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Everything a sighted user reads off the chip, in one phrase. */
function chipLabel(s: AdminShowtime, time: string): string {
  const parts = [s.movieTitle, time, s.format, s.hallName, `${s.sold}/${s.capacity} суудал`];
  if (s.status === 'cancelled') parts.push('цуцлагдсан');
  return parts.join(', ');
}
