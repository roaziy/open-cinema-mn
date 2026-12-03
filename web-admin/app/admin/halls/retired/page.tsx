import type { Metadata } from 'next';
import Link from 'next/link';
import { HallCard } from '@/components/halls/HallCard';
import { RestoreHallButton } from '@/components/halls/RestoreHallButton';
import { IconBuilding } from '@/components/icons';
import { PageCrumb } from '@/components/shell/crumb';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getHalls, safely } from '@/lib/admin-data';

export const metadata: Metadata = { title: 'Ашиглалтаас гарсан танхим' };

const TITLE = 'Ашиглалтаас гарсан танхим';

export default async function RetiredHallsPage() {
  const [branches, everyHall] = await Promise.all([safely(getBranches), safely(() => getHalls())]);
  if (!branches || !everyHall) {
    return (
      <>
        <PageCrumb label="Ашиглалтаас гарсан" />
        <PageHeader title={TITLE} />
        <ErrorState message="Танхимын жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  const retired = everyHall.filter((h) => h.retired);
  const groups = branches
    .map((b) => ({ branch: b, halls: retired.filter((h) => h.branchId === b.id) }))
    .filter((g) => g.halls.length > 0);
  return (
    <>
      <PageCrumb label="Ашиглалтаас гарсан" />
      <PageHeader
        title={TITLE}
        subtitle="Танхимын жагсаалт, хуваарьт харагдахгүй. Өмнөх үзвэр, тасалбар, борлуулалт нь хадгалагдсан."
      />
      {groups.length === 0 ? (
        <Empty title="Ашиглалтаас гарсан танхим алга">
          <Link href="/admin/halls" className={buttonClass('secondary', 'sm')}>
            Бүх танхим руу буцах
          </Link>
        </Empty>
      ) : (
        <div className="space-y-6">
          {groups.map(({ branch, halls }) => (
            <section key={branch.id} aria-labelledby={`r-${branch.id}`}>
              <h2
                id={`r-${branch.id}`}
                className="mb-2.5 flex items-center gap-2 text-[15px] font-semibold text-ink"
              >
                <IconBuilding
                  size={16}
                  strokeWidth={1.75}
                  className="shrink-0 text-muted"
                  aria-hidden
                />
                {branch.name}
                <span className="text-[13px] font-normal text-muted tabular-nums">
                  {halls.length}
                </span>
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {halls.map((h) => (
                  <li key={h.id}>
                    <HallCard
                      hall={h}
                      faded
                      footer={
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="neutral">Ашиглалтаас гарсан</Badge>
                          <RestoreHallButton id={h.id} name={h.name} />
                        </div>
                      }
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
