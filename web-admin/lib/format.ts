import { AdminShowtimeListQuery, ubBusinessDate, ubDate, ubDayRange } from '@/lib/shared';

/** Plain count grouped like money (`1,200`), so numbers on one screen read alike. */
export function count(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Axis-friendly short number: 1500000 -> "1.5M", 25000 -> "25K". */
export function compact(v: number): string {
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1000) return `${+(v / 1000).toFixed(0)}K`;
  return String(v);
}

/** A "nice" axis ceiling: 1, 2, 2.5 or 5 times a power of ten. */
export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}

/** 0..1 -> "72%". */
export function pct(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export function todayUb(now: Date = new Date()): string {
  return ubDate(now);
}

/** The cinema's current day: runs 05:00 to 05:00, so a 00:30 show still belongs to the evening before. */
export function businessToday(now: Date = new Date()): string {
  return ubBusinessDate(now);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** UTC instant (ISO) of a Ulaanbaatar wall-clock date and "HH:mm". */
export function ubInstant(date: string, time: string): string {
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  return new Date(ubDayRange(date).start.getTime() + (hh * 60 + mm) * 60_000).toISOString();
}

/** Minutes since the Ulaanbaatar midnight of `date` (may be negative or above 1440). */
export function minutesIntoDay(date: string, instant: Date | string): number {
  const t = typeof instant === 'string' ? new Date(instant) : instant;
  return Math.round((t.getTime() - ubDayRange(date).start.getTime()) / 60_000);
}

const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

export function weekdayMn(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] as string;
}

/** "11-р сарын 8" */
export function dayMonth(date: string): string {
  const [, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${m}-р сарын ${d}`;
}

/**
 * Which day a time on a list belongs to: nothing for today, "Маргааш" for tomorrow, otherwise a
 * short date ("11-14"), so a showing on another day is never read as a time today.
 */
export function dayPrefix(startsAt: string, today: string): string {
  const day = ubDate(startsAt);
  if (day === today) return '';
  if (day === addDays(today, 1)) return 'Маргааш';
  return day.slice(5);
}

/** Change against a baseline as a rounded percent, or null when there is nothing to compare. */
export function deltaPct(now: number, before: number): number | null {
  if (before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

const DateField = AdminShowtimeListQuery.shape.from.unwrap();

/** A real calendar date (YYYY-MM-DD). Overflow such as 2026-02-30 is rejected. */
export function isDate(v: string | undefined): v is string {
  return v !== undefined && DateField.safeParse(v).success;
}

const CLOCK = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ulaanbaatar',
});

/** "19:05" in Ulaanbaatar time. */
export function clockUb(instant: string | Date): string {
  return CLOCK.format(typeof instant === 'string' ? new Date(instant) : instant);
}

/**
 * A typed 24-hour time as "HH:mm", or null when it is not one: "1830", "18:30", "18.30", "9:5"
 * is not (minutes take two digits), "18" is 18:00. Minutes snap to the nearest `step`.
 */
export function parseTime(text: string, step = 5): string | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.\s]?(\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  // ponytail: snaps down at the top of the hour (58 → 55), never rolls into the next hour.
  const snapped = Math.min(Math.round(min / step) * step, 60 - step);
  return `${String(h).padStart(2, '0')}:${String(snapped).padStart(2, '0')}`;
}
