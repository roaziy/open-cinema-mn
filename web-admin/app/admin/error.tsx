'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { IconWarning } from '@/components/icons';
import { Button, buttonClass } from '@/components/ui/Button';
import { PageFallback } from '@/components/ui/PageFallback';
import { errorDigest } from '@/lib/error-digest';

/** A page that threw while rendering: the shell stays, the page says so and offers a retry. */
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  const digest = errorDigest(error);
  return (
    <PageFallback
      icon={IconWarning}
      title="Хуудсыг харуулж чадсангүй"
      actions={
        <>
          <Button variant="primary" onClick={retry}>
            Дахин оролдох
          </Button>
          <Link href="/admin" className={buttonClass('secondary')}>
            Хяналтын самбар
          </Link>
        </>
      }
    >
      <p>Гэнэтийн алдаа гарлаа. Дахин оролдоод болохгүй бол хэсэг хүлээгээд дахин нээнэ үү.</p>
      {digest && <p className="font-mono text-xs">Алдааны код: {digest}</p>}
    </PageFallback>
  );
}
