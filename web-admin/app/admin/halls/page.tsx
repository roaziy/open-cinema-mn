import type { Metadata } from 'next';
import Link from 'next/link';
import { HallCard } from '@/components/halls/HallCard';
import { IconBuilding, IconPlus } from '@/components/icons';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getHalls, safely } from '@/lib/admin-data';

export const metadata: Metadata = { title: 'Танхим' };

export default async function HallsPage() {
  const [branches, everyHall] = await Promise.all([safely(getBranches), safely(() => getHalls())]);
  const add = (
    <Link href="/admin/halls/new" className={buttonClass('primary')}>
      <IconPlus size={16} aria-hidden />
      Шинэ танхим
    </Link>
  );
  if (!branches || !everyHall) {
    return (
      <>
        <PageHeader title="Танхим" action={add} />
        <ErrorState message="Танхимын жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  const halls = everyHall.filter((h) => !h.retired);
  const retired = everyHall.length - halls.length;
  return (
    <>
      <PageHeader
        title="Танхим"
        subtitle={`Нийт ${halls.length} танхим, ${branches.length} салбар`}
        action={
          <div className="flex flex-wrap gap-2">
            {retired > 0 && (
              <Link href="/admin/halls/retired" className={buttonClass('secondary')}>
                Ашиглалтаас гарсан
                <span className="text-muted tabular-nums">{retired}</span>
              </Link>
            )}
            {add}
          </div>
        }
      />
      {branches.length === 0 ? (
        <Empty title="Салбар алга">
          <p>Танхим нэмэхийн өмнө салбар нэмнэ үү.</p>
          <Link href="/admin/branches" className={`${buttonClass('secondary', 'sm')} mt-3`}>
            Салбар нэмэх
          </Link>
        </Empty>
      ) : (
        <div className="space-y-6">
          {branches.map((b) => {
            const rows = halls.filter((h) => h.branchId === b.id);
            return (
              <section key={b.id} aria-labelledby={`b-${b.id}`}>
                <h2
                  id={`b-${b.id}`}
                  className="mb-2.5 flex items-center gap-2 text-[15px] font-semibold text-ink"
                >
                  <IconBuilding
                    size={16}
                    strokeWidth={1.75}
                    className="shrink-0 text-muted"
                    aria-hidden
                  />
                  {b.name}
                  <span className="text-[13px] font-normal text-muted tabular-nums">
                    {rows.length}
                  </span>
                </h2>
                {rows.length === 0 ? (
                  <Empty title="Энэ салбарт танхим алга">
                    <Link
                      href={`/admin/halls/new?branch=${b.id}`}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Танхим нэмэх
                    </Link>
                  </Empty>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {rows.map((h) => (
                      <li key={h.id}>
                        <HallCard hall={h} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
