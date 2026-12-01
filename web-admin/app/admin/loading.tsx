import { Skeleton } from '@/components/shadcn/skeleton';

const CARDS = ['a', 'b', 'c', 'd', 'e', 'f'];

/**
 * Shown while a page's data loads; the sidebar and top bar stay. Fades in after a beat so quick
 * loads never flash it.
 */
export default function AdminLoading() {
  return (
    <div role="status" className="animate-in fade-in fill-mode-backwards delay-200 duration-300">
      <span className="sr-only">Ачаалж байна…</span>
      <div className="mb-6 space-y-2.5">
        <Skeleton className="h-8 w-52 rounded-lg" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((k) => (
          <Skeleton key={k} className="h-32 rounded-panel" />
        ))}
      </div>
    </div>
  );
}
