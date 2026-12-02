'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { IconDashboard, IconLineSpacing, IconList } from '@/components/icons';
import { reducedMotion } from '@/lib/use-follow';

export type SessionRow = {
  id: string;
  time: string;
  day: string | null;
  title: string;
  hall: string;
  branch: string;
  sold: number;
  capacity: number;
};

type View = 'table' | 'cards';

/** Per-item stagger of the outgoing list, ms; each item fades for 100 ms. */
const OUT_STEP: Record<View, number> = { table: 15, cards: 20 };
const OUT_MS = 100;
const VIEWS: { key: View; label: string; Icon: typeof IconList }[] = [
  { key: 'table', label: 'Хүснэгт', Icon: IconList },
  { key: 'cards', label: 'Карт', Icon: IconDashboard },
];

/**
 * The next sessions as a table or as cards, with a row-density toggle. Switching fades the old
 * list out top-first, then staggers the new one in; Reduce Motion swaps at once.
 */
export function UpcomingSessions({
  rows,
  children,
}: {
  rows: SessionRow[];
  /** Shown instead of the list when there are no rows. */
  children: React.ReactNode;
}) {
  const [view, setView] = useState<View>('table');
  const [shown, setShown] = useState<View>('table');
  const [leaving, setLeaving] = useState(false);
  const [entering, setEntering] = useState(false);
  const [roomy, setRoomy] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (next: View) => {
    if (next === view) return;
    setView(next);
    clearTimeout(timer.current);
    if (next === shown) return setLeaving(false);
    if (reducedMotion()) {
      setShown(next);
      setEntering(false);
      return;
    }
    setLeaving(true);
    timer.current = window.setTimeout(
      () => {
        setShown(next);
        setLeaving(false);
        setEntering(true);
      },
      OUT_MS + OUT_STEP[shown] * Math.max(rows.length - 1, 0),
    );
  };

  const motion = (i: number): { className: string; style?: React.CSSProperties } => {
    if (leaving)
      return {
        className: 'animate-out fade-out duration-100 ease-in fill-mode-forwards',
        style: { animationDelay: `${i * OUT_STEP[shown]}ms` },
      };
    if (!entering) return { className: '' };
    return shown === 'cards'
      ? {
          className:
            'animate-in fade-in slide-in-from-bottom-2 zoom-in-98 duration-180 ease-out fill-mode-both',
          style: { animationDelay: `${i * 50}ms` },
        }
      : {
          className: 'animate-in fade-in duration-100 ease-out fill-mode-both',
          style: { animationDelay: `${i * 8}ms` },
        };
  };

  const pad = `transition-[padding] duration-180 ease-out motion-reduce:transition-none ${
    roomy ? 'py-4' : 'py-2.5'
  }`;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="up-h" className="text-[15px] font-semibold text-ink">
          Дараагийн үзвэр
        </h2>
        {rows.length > 0 && (
          <span className="text-[13px] text-muted tabular-nums">
            {rows.length} үзвэр · эхлэх цагаар
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {rows.length > 0 && (
            <>
              <button
                type="button"
                aria-pressed={roomy}
                aria-label="Мөрийн зай"
                title="Мөрийн зай"
                onClick={() => setRoomy((r) => !r)}
                className={`focus-ring grid size-8 place-items-center rounded-full transition-colors duration-100 ${
                  roomy ? 'bg-action/15 text-action' : 'bg-fill text-body hover:text-ink'
                }`}
              >
                <IconLineSpacing size={16} />
              </button>
              <fieldset
                aria-label="Харагдац"
                className="relative grid grid-cols-2 rounded-full bg-fill p-0.5"
              >
                <span
                  aria-hidden
                  className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-thumb shadow-sm transition-[translate] duration-90 ease-out motion-reduce:transition-none ${
                    view === 'cards' ? 'translate-x-full' : ''
                  }`}
                />
                {VIEWS.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={view === key}
                    onClick={() => pick(key)}
                    className={`focus-ring relative inline-flex h-7 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors duration-90 ${
                      view === key ? 'text-ink' : 'text-body hover:text-ink'
                    }`}
                  >
                    <Icon size={14} />
                    {label}
                  </button>
                ))}
              </fieldset>
            </>
          )}
          <Link
            href="/admin/schedule"
            className="focus-ring rounded px-1 text-[13px] font-medium text-action transition-colors hover:text-action-hover"
          >
            Хуваарь
          </Link>
        </div>
      </div>

      {rows.length === 0 ? (
        children
      ) : shown === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="pb-2 pr-3 font-medium">Цаг</th>
                <th className="pb-2 pr-3 font-medium">Кино</th>
                <th className="pb-2 pr-3 font-medium">Танхим</th>
                <th className="pb-2 text-right font-medium">Дүүргэлт</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rows.map((u, i) => {
                const m = motion(i);
                return (
                  <tr
                    key={u.id}
                    className={`${m.className} motion-reduce:animate-none`}
                    style={m.style}
                  >
                    <td className={`${pad} pr-3 font-medium text-ink tabular-nums`}>
                      {u.day && (
                        <span className="mr-1.5 text-xs font-normal text-muted">{u.day}</span>
                      )}
                      {u.time}
                    </td>
                    <td className={`${pad} max-w-[200px] truncate pr-3 text-ink`}>{u.title}</td>
                    <td className={`${pad} pr-3 text-muted`}>
                      {u.hall}
                      <span className="text-muted/70"> · {u.branch}</span>
                    </td>
                    <td className={pad}>
                      <div className="ml-auto flex items-center justify-end gap-2.5">
                        <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-fill sm:block">
                          <div
                            className="h-full rounded-full bg-hue-green"
                            style={{ width: `${fill(u)}%` }}
                          />
                        </div>
                        <span className="w-[68px] text-right text-[13px] text-body tabular-nums">
                          {u.sold}/{u.capacity}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((u, i) => {
            const m = motion(i);
            return (
              <li
                key={u.id}
                className={`rounded-card bg-fill/60 px-3.5 ${pad} ${m.className} motion-reduce:animate-none`}
                style={m.style}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[17px] font-semibold leading-tight text-ink tabular-nums">
                    {u.day && (
                      <span className="mr-1.5 text-xs font-normal text-muted">{u.day}</span>
                    )}
                    {u.time}
                  </p>
                  <p className="text-[13px] text-body tabular-nums">
                    {u.sold}/{u.capacity}
                  </p>
                </div>
                <p className="mt-1 truncate text-sm text-ink">{u.title}</p>
                <p className="truncate text-[13px] text-muted">
                  {u.hall} · {u.branch}
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/10">
                  <div
                    className="h-full rounded-full bg-hue-green"
                    style={{ width: `${fill(u)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

const fill = (u: SessionRow) => (u.capacity > 0 ? Math.round((u.sold / u.capacity) * 100) : 0);
