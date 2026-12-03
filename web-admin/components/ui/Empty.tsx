import type { ReactNode } from 'react';

/**
 * Honest empty state: says what is missing and what to do about it. Standalone it draws its own
 * dashed frame; `bare` drops the frame for use inside a card that already has one.
 */
export function Empty({
  title,
  children,
  bare = false,
}: {
  title: string;
  children?: ReactNode;
  bare?: boolean;
}) {
  return (
    <div
      className={
        bare
          ? 'px-2 py-8 text-center'
          : 'rounded-panel border border-dashed border-ink/10 px-6 py-10 text-center'
      }
    >
      <p className="text-[15px] font-medium text-ink">{title}</p>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}
