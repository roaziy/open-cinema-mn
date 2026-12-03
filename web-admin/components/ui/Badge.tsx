import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'success' | 'danger' | 'neutral' | 'info' | 'warning';

const TONE: Record<BadgeTone, string> = {
  success: 'bg-success/15 text-success',
  danger: 'bg-danger/15 text-danger',
  neutral: 'bg-fill text-body',
  info: 'bg-action/15 text-action',
  warning: 'bg-hue-yellow/15 text-warning',
};

/** A small status pill. One shape for every table, bar and card that shows a state. */
export function Badge({
  tone = 'neutral',
  className,
  children,
  ...rest
}: { tone?: BadgeTone; className?: string; children: ReactNode } & Omit<
  React.ComponentProps<'span'>,
  'className' | 'children'
>) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium',
        TONE[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
