import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BranchEditButton } from '@/components/branches/BranchEditButton';
import { IconHall, IconPlus } from '@/components/icons';
import { HallName } from '@/components/ui/BrandLogos';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Photo } from '@/components/ui/Photo';
import { getBranches, getHalls, safely } from '@/lib/admin-data';
import { count } from '@/lib/format';

export const metadata: Metadata = { title: 'Салбар' };

type Props = { params: Promise<{ id: string }> };

export default async function BranchPage({ params }: Props) {
  const { id } = await params;
  const [branches, allHalls] = await Promise.all([safely(getBranches), safely(() => getHalls(id))]);
  if (!branches || !allHalls) {
    return (
      <>
        <PageHeader title="Салбар" />
        <ErrorState message="Салбарын мэдээллийг ачаалж чадсангүй." />
      </>
    );
  }
  const branch = branches.find((b) => b.id === id);
  if (!branch) notFound();
  const halls = allHalls.filter((h) => !h.retired);
  return (
    <>
      <Photo
        of={branch}
        className="mb-5 h-44 w-full rounded-panel border border-hairline sm:h-56"
      />
      <PageHeader
        title={branch.name}
        subtitle={branch.address}
        action={
          <div className="flex gap-2">
            <BranchEditButton branch={branch} />
            <Link href={`/admin/halls/new?branch=${branch.id}`} className={buttonClass('primary')}>
              <IconPlus size={16} aria-hidden />
              Шинэ танхим
            </Link>
          </div>
        }
      />
      {halls.length === 0 ? (
        <Empty title="Энэ салбарт танхим алга">
          Танхим нэмж, суудлын зохион байгуулалтыг тохируулна.
        </Empty>
      ) : (
        <>
          <h2 className="mb-2.5 flex items-center gap-2 text-[15px] font-semibold text-ink">
            Танхим
            <span className="text-[13px] font-normal text-muted tabular-nums">{halls.length}</span>
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
            {halls.map((h) => (
              <li key={h.id}>
                <Link
                  href={`/admin/halls/${h.id}`}
                  className="focus-ring highlight flex items-center gap-3 rounded-panel border border-hairline bg-raised p-3.5 transition-colors hover:border-ink/15"
                >
                  <IconHall
                    size={20}
                    strokeWidth={1.75}
                    className="shrink-0 text-muted"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                      <HallName name={h.name} />
                    </p>
                    <p className="text-xs text-muted">
                      Дэлгэц {h.screen_width_m} × {h.screen_height_m} м
                    </p>
                  </div>
                  <p className="text-[15px] font-semibold text-ink tabular-nums">
                    {count(h.seatCount)}{' '}
                    <span className="text-xs font-normal text-muted">суудал</span>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
