'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { call, messageOf } from '@/lib/client-api';
import type { AdminHallDetail } from '@/lib/shared';

/** Puts a retired hall back on the halls list and the schedule. */
export function RestoreHallButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onClick={() =>
        start(async () => {
          try {
            const hall = await call<AdminHallDetail>('PATCH', `/admin/halls/${id}`, {
              retired: false,
            });
            if (hall.retired) throw new Error('not restored');
            toast.success(`${name} сэргээгдлээ`);
            router.refresh();
          } catch (err) {
            toast.error(messageOf(err));
          }
        })
      }
    >
      {busy ? 'Сэргээж байна…' : 'Сэргээх'}
    </Button>
  );
}
