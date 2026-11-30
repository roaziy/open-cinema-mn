'use client';

import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button } from '@/components/shadcn/button';

/** Action-blue primary button that locks itself while its form is submitting. */
export function SubmitButton({
  children,
  pending: busy,
}: {
  children: ReactNode;
  pending?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-11 w-full rounded-card text-[15px] font-semibold disabled:opacity-70"
    >
      {pending ? (busy ?? 'Түр хүлээнэ үү…') : children}
    </Button>
  );
}
