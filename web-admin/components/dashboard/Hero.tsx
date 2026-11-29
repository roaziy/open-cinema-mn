import type { ReactNode } from 'react';

type Art = { id: string; title: string; posterUrl: string };

export type HeroTile = {
  label: string;
  value: string;
  foot: ReactNode;
  icon: ReactNode;
  /** Colour only where it means something: money in, money back, or nothing special. */
  tone: 'money' | 'loss' | 'plain';
};

const TONE = {
  money: 'bg-success/15 text-success',
  loss: 'bg-danger/15 text-danger',
  plain: 'bg-ink/10 text-ink',
} as const;

const TILT = [
  '-rotate-6',
  'rotate-3 translate-y-3',
  '-rotate-2 -translate-y-1',
  'rotate-6 translate-y-4',
];

/**
 * The dashboard's opening banner, in the page's own theme: the films now showing are the
 * artwork, today's numbers sit on frosted tiles over them.
 */
export function Hero({
  title,
  subtitle,
  art,
  tiles,
  children,
}: {
  title: string;
  subtitle: string;
  art: Art[];
  tiles: HeroTile[];
  /** Page filters, under the subtitle. */
  children?: ReactNode;
}) {
  const lead = art[0];
  return (
    <section
      aria-labelledby="hero-h"
      className="highlight relative isolate overflow-hidden rounded-[20px] border border-hairline bg-raised text-body"
    >
      {lead && (
        // biome-ignore lint/performance/noImgElement: posters come from arbitrary storage hosts
        <img
          src={lead.posterUrl}
          alt=""
          aria-hidden
          className="absolute -top-24 right-0 -z-10 h-[140%] w-2/3 object-cover opacity-20 blur-3xl dark:opacity-35"
        />
      )}
      {art.length > 0 && (
        <div
          aria-hidden
          className="pointer-events-none absolute top-6 right-8 -z-10 hidden md:flex"
        >
          {art.slice(0, 4).map((m, i) => (
            // biome-ignore lint/performance/noImgElement: posters come from arbitrary storage hosts
            <img
              key={m.id}
              src={m.posterUrl}
              alt=""
              className={`-ml-10 aspect-[2/3] w-[112px] rounded-xl object-cover shadow-[0_14px_32px_rgb(0_0_0/0.22)] ring-1 ring-ink/10 dark:shadow-[0_18px_40px_rgb(0_0_0/0.5)] first:ml-0 ${TILT[i]}`}
            />
          ))}
        </div>
      )}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-r from-raised via-raised/85 to-raised/10"
      />

      <div className="p-6 sm:p-8">
        <h1
          id="hero-h"
          className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[32px]"
        >
          {title}
        </h1>
        <p className="mt-1.5 text-[15px] text-muted">{subtitle}</p>
        {children && <div className="mt-5">{children}</div>}

        <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div
              key={t.label}
              className="min-w-0 rounded-2xl bg-raised/60 p-4 ring-1 ring-ink/10 backdrop-blur-md dark:bg-ink/[0.05] max-sm:first:col-span-2 max-sm:last:col-span-2 sm:p-5"
            >
              <dt className="flex items-center gap-2.5 text-[13px] text-muted">
                <span
                  aria-hidden
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${TONE[t.tone]}`}
                >
                  {t.icon}
                </span>
                <span className="truncate">{t.label}</span>
              </dt>
              <dd className="mt-3 truncate text-[22px] font-semibold leading-tight text-ink tabular-nums sm:text-[28px]">
                {t.value}
              </dd>
              <dd className="mt-1 min-h-5 text-[13px] text-muted">{t.foot}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
