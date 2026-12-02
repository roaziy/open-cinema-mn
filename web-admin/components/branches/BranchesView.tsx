'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconPen, IconPlus } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { PageHeader } from '@/components/ui/PageHeader';
import { Photo } from '@/components/ui/Photo';
import { count } from '@/lib/format';
import type { Branch } from '@/lib/shared';
import { BranchDrawer } from './BranchDrawer';

export type BranchRow = Branch & { halls: number; seats: number; today: number };

export function BranchesView({ branches }: { branches: BranchRow[] }) {
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);
  return (
    <>
      <PageHeader
        title="Салбар"
        subtitle={`Нийт ${branches.length} салбар`}
        action={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <IconPlus size={16} aria-hidden />
            Шинэ салбар
          </Button>
        }
      />
      {branches.length === 0 ? (
        <Empty title="Салбар бүртгэгдээгүй байна">
          Эхний салбараа нэмээд танхим, үзвэр үүсгэнэ.
        </Empty>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {branches.map((b) => {
            return (
              <li
                key={b.id}
                className="highlight group relative overflow-hidden rounded-panel border border-hairline bg-raised"
              >
                <Photo of={b} className="aspect-[16/7] w-full border-b border-hairline" />
                <div className="flex items-start gap-3 px-4 pt-3.5">
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/admin/branches/${b.id}`}
                      className="focus-ring block truncate rounded text-[15px] font-semibold text-ink after:absolute after:inset-0 after:rounded-panel"
                    >
                      {b.name}
                    </Link>
                    <p className="truncate text-[13px] text-muted">{b.address}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditing(b)}
                    aria-label={`${b.name} засах`}
                    className="focus-ring relative z-10 -mr-1 -mt-1 flex size-8 items-center justify-center rounded-card text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
                  >
                    <IconPen size={16} />
                  </button>
                </div>
                <dl className="mx-4 mt-4 mb-4 grid grid-cols-3 gap-2 border-t border-hairline pt-3">
                  {[
                    ['Танхим', b.halls],
                    ['Суудал', b.seats],
                    ['Өнөөдрийн үзвэр', b.today],
                  ].map(([label, v]) => (
                    <div key={label}>
                      <dt className="truncate text-xs text-muted">{label}</dt>
                      <dd className="text-lg font-semibold text-ink tabular-nums">
                        {count(v as number)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      <BranchDrawer
        key={editing === 'new' || editing === null ? 'new' : editing.id}
        branch={editing === 'new' || editing === null ? null : editing}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </>
  );
}
