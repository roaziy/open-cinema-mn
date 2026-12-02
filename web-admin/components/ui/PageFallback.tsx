import type { ComponentType, ReactNode } from 'react';
import type { IconProps } from '@/components/icons';

/** A page that could not be shown (not found, crashed), in place of its content in the shell. */
export function PageFallback({
  icon: Icon,
  title,
  children,
  actions,
}: {
  icon: ComponentType<IconProps>;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center py-16 text-center sm:py-24">
      <span className="grid size-12 place-items-center rounded-card border border-hairline bg-raised text-muted">
        <Icon size={22} />
      </span>
      <h1 className="mt-5 text-[22px] leading-tight font-semibold text-ink">{title}</h1>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
    </section>
  );
}
