import type { ReactNode } from 'react';

/**
 * The foot of an editor: status on the left, the primary action (and a menu of destructive ones)
 * on the right. Sticks to the bottom of the viewport so Save is never a long scroll away.
 */
export function SaveBar({ status, children }: { status?: ReactNode; children: ReactNode }) {
  return (
    <div className="highlight sticky bottom-4 z-20 flex flex-wrap items-center gap-3 rounded-panel border border-hairline bg-raised/90 px-4 py-3 backdrop-blur">
      <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2">{status}</div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
