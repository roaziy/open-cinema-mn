import type { ReactNode } from 'react';

/** Page title, one line of context, an optional action and an optional filter row under it. */
export function PageHeader({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Filters for the whole page (branch, dates); sits under the title. */
  children?: ReactNode;
}) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-ink">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </header>
  );
}
