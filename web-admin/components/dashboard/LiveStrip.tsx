'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconMinus,
} from '@/components/icons';

export type LiveScan = {
  id: string;
  time: string;
  title: string;
  detail: string;
  label: string;
  tone: 'admit' | 'neutral' | 'reject';
};

const TONE = {
  admit: { tile: 'bg-success/15 text-success', text: 'text-success', Icon: IconCheck },
  neutral: { tile: 'bg-ink/10 text-body', text: 'text-body', Icon: IconMinus },
  reject: { tile: 'bg-danger/15 text-danger', text: 'text-danger', Icon: IconClose },
} as const;

const EVERY_MS = 4500;

/**
 * Today's door scans as a ticker, newest first. Steps on its own every few seconds unless the
 * pointer or focus is on it; the arrows step by hand.
 */
export function LiveStrip({ scans, href }: { scans: LiveScan[]; href: string }) {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  const n = scans.length;

  useEffect(() => {
    if (n < 2 || held) return;
    const t = setInterval(() => setI((v) => (v + 1) % n), EVERY_MS);
    return () => clearInterval(t);
  }, [n, held]);

  const s = scans[Math.min(i, n - 1)];
  const tone = s ? TONE[s.tone] : null;

  return (
    <section
      aria-label="Хаалганы сүүлийн шалгалт"
      className="relative flex h-14 items-center gap-3 overflow-hidden rounded-panel border border-hairline bg-raised px-4"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-wide text-success">
        <span aria-hidden className="size-1.5 rounded-full bg-success" />
        LIVE
      </span>
      <span aria-hidden className="h-5 w-px shrink-0 bg-hairline" />

      {s && tone ? (
        <div
          key={s.id}
          className="flex min-w-0 flex-1 animate-in items-center gap-3 fade-in slide-in-from-bottom-1 duration-200 ease-out motion-reduce:animate-none"
        >
          <span
            aria-hidden
            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tone.tile}`}
          >
            <tone.Icon size={16} />
          </span>
          <p className="flex min-w-0 items-baseline gap-2 text-sm">
            <span className="truncate font-medium text-ink">{s.title}</span>
            <span className={`shrink-0 font-medium ${tone.text}`}>{s.label}</span>
            <span className="hidden truncate text-muted sm:inline">{s.detail}</span>
          </p>
        </div>
      ) : (
        <p className="min-w-0 flex-1 truncate text-sm text-muted">
          Өнөөдөр хаалган дээр тасалбар уншуулаагүй байна.
        </p>
      )}

      <div className="flex shrink-0 items-center gap-1 text-xs text-muted tabular-nums">
        {s && <span className="mr-1 hidden sm:inline">{s.time}</span>}
        {n > 1 && (
          <>
            <span className="mr-1 hidden md:inline">
              {i + 1}/{n}
            </span>
            <button
              type="button"
              aria-label="Өмнөх"
              onClick={() => setI((v) => (v - 1 + n) % n)}
              className="focus-ring hidden size-7 items-center justify-center rounded-md hover:bg-fill hover:text-ink sm:flex"
            >
              <IconChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Дараах"
              onClick={() => setI((v) => (v + 1) % n)}
              className="focus-ring hidden size-7 items-center justify-center rounded-md hover:bg-fill hover:text-ink sm:flex"
            >
              <IconChevronRight size={16} />
            </button>
          </>
        )}
        <Link href={href} className="focus-ring ml-1 rounded px-1 text-[13px] hover:text-ink">
          Бүгд
        </Link>
      </div>

      <span
        aria-hidden
        className="absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-action to-transparent opacity-70"
      />
    </section>
  );
}
