import { initials } from '@/lib/hues';

/** Initials on a quiet neutral disc: colour is kept for things that mean something. */
export function Avatar({ name, size = 32 }: { name: string | null; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-fill font-semibold text-ink ring-1 ring-ink/10 ring-inset"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}
