import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/shadcn/alert';
import { cn } from '@/lib/utils';

export type NoticeTone = 'danger' | 'warning' | 'info' | 'success';

const TONE: Record<NoticeTone, { box: string; dot: string; text: string }> = {
  danger: { box: 'border-hue-red/25 bg-hue-red/10', dot: 'bg-hue-red', text: 'text-danger' },
  warning: {
    box: 'border-hue-yellow/30 bg-hue-yellow/10',
    dot: 'bg-hue-yellow',
    text: 'text-body',
  },
  info: { box: 'border-action/25 bg-action/10', dot: 'bg-action', text: 'text-body' },
  success: {
    box: 'border-hue-green/25 bg-hue-green/10',
    dot: 'bg-hue-green',
    text: 'text-body',
  },
};

/**
 * Inline callout with a status dot. Red errors are announced to screen readers when they appear;
 * the other tones are polite. `action` sits right-aligned (a button that resolves the notice).
 */
export function Notice({
  children,
  tone = 'danger',
  action,
}: {
  children: ReactNode;
  tone?: NoticeTone;
  action?: ReactNode;
}) {
  const t = TONE[tone];
  return (
    <Alert
      variant={tone === 'danger' ? 'destructive' : 'default'}
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-2.5 rounded-card px-3 py-2.5', t.box)}
    >
      <span aria-hidden className={cn('mt-[5px] size-2 shrink-0 rounded-full', t.dot)} />
      <AlertDescription className={cn('flex-1 text-[13px] leading-snug', t.text)}>
        {children}
      </AlertDescription>
      {action && <div className="-my-1 shrink-0 self-center">{action}</div>}
    </Alert>
  );
}
