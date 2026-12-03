'use client';

import { useEffect, useSyncExternalStore } from 'react';

// ponytail: one module-level slot; the header shows one page at a time.
let label: string | null = null;
const listeners = new Set<() => void>();
const set = (next: string | null) => {
  label = next;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Names the open item (a movie, a hall) as the last step of the top-bar breadcrumb. */
export function PageCrumb({ label: next }: { label: string }) {
  useEffect(() => {
    set(next);
    return () => set(null);
  }, [next]);
  return null;
}

/** The label a page set with `PageCrumb`, if any. */
export function usePageCrumb(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => label,
    () => null,
  );
}
