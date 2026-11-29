import Link from 'next/link';
import { IconMore, IconTicket } from '@/components/icons';
import { HUES } from '@/lib/hues';
import type { ShellData } from '@/lib/shell-data';

/**
 * Sidebar foot card (shadcn/studio dashboard shell 09): a soft accent glow, an icon tile, today's
 * fill as the one big number and the branches showing today as a stacked group.
 */
export function TodayCard({ data, onNavigate }: { data: ShellData; onNavigate?: () => void }) {
  const { sold, capacity } = data.today;
  const pct = capacity > 0 ? Math.min(100, Math.round((sold / capacity) * 100)) : 0;
  const value = data.failed ? '–' : capacity > 0 ? `${pct}%` : '0';
  const detail = data.failed
    ? 'Мэдээлэл ачаалж чадсангүй'
    : capacity > 0
      ? `${sold} / ${capacity} суудал`
      : 'Өнөөдөр сеанс алга';
  const live = data.branches.filter((b) => b.showtimes > 0).slice(0, 4);

  return (
    <div className="relative flex flex-col gap-4 overflow-hidden rounded-md border p-4">
      {/* The glow: one blurred accent circle in the top-left corner. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-14 -left-10 size-36 rounded-full bg-primary/40 opacity-50 blur-2xl"
      />
      <div className="relative flex items-center justify-between gap-4">
        <span className="flex size-8 items-center justify-center rounded-sm bg-sidebar shadow-lg">
          <IconTicket className="size-4" />
        </span>
        <Link
          href="/admin/today"
          onClick={onNavigate}
          aria-label="Өнөөдрийн сеанс"
          className="focus-ring -mr-1 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <IconMore className="size-4" />
        </Link>
      </div>
      <div className="relative flex items-end justify-between gap-4">
        <div className="whitespace-nowrap">
          <p className="mb-2 text-sm">Өнөөдрийн дүүргэлт</p>
          <p className="text-xl font-semibold tabular-nums" title={detail}>
            {value}
          </p>
        </div>
        {live.length > 0 && (
          <div className="flex -space-x-3">
            {live.map((b) => (
              <span
                key={b.id}
                title={`${b.name}: ${b.showtimes} сеанс`}
                className="flex size-8 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-sidebar"
                style={{ background: HUES[b.hue] }}
              >
                {b.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
        )}
      </div>
      <span className="sr-only">{detail}</span>
    </div>
  );
}
