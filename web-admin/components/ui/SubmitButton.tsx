'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/shadcn/button';
import { cn } from '@/lib/utils';

/** Action-blue primary button that locks itself while its form is submitting. */
export function SubmitButton({
  children,
  pending: busy,
  className,
}: {
  children: ReactNode;
  pending?: string;
  /** Replaces the default full-width layout. */
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      className={cn(
        'h-11 w-full rounded-card text-[15px] font-semibold disabled:opacity-70',
        className,
      )}
    >
      {pending ? (busy ?? 'Түр хүлээнэ үү…') : children}
    </Button>
  );
}
