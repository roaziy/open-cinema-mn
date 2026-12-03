'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { errorDigest } from '@/lib/error-digest';
import { GuestNotice } from './GuestNotice';

/** The full-page crash message, for errors no inner boundary caught. */
export function CrashNotice({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const digest = errorDigest(error);
  return (
    <GuestNotice title="Алдаа гарлаа">
      <p>Хуудсыг харуулж чадсангүй. Дахин оролдоод болохгүй бол хэсэг хүлээгээд дахин нээнэ үү.</p>
      {digest && <p className="font-mono text-xs text-muted">Алдааны код: {digest}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button variant="primary" onClick={retry}>
          Дахин оролдох
        </Button>
        {/* A plain link: the app's router may be what broke. */}
        <a
          href="/"
          className="focus-ring inline-flex h-10 items-center rounded-card px-3 text-sm font-medium text-body hover:text-ink"
        >
          Нүүр хуудас
        </a>
      </div>
    </GuestNotice>
  );
}
