import type { Metadata } from 'next';
import Link from 'next/link';
import { IconHall, IconLock, IconPlus } from '@/components/icons';
import { BrandLogos } from '@/components/ui/BrandLogos';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getHalls, safely } from '@/lib/admin-data';
import { count } from '@/lib/format';

export const metadata: Metadata = { title: 'Заал' };

export default async function HallsPage() {
  const [branches, halls] = await Promise.all([safely(getBranches), safely(() => getHalls())]);
  const add = (
    <Link href="/admin/halls/new" className={buttonClass('primary')}>
      <IconPlus size={16} aria-hidden />
      Шинэ заал
    </Link>
  );
  if (!branches || !halls) {
    return (
      <>
        <PageHeader title="Заал" action={add} />
        <ErrorState message="Заалын жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Заал"
        subtitle={`Нийт ${halls.length} заал, ${branches.length} салбар`}
        action={add}
      />
      {branches.length === 0 ? (
        <Empty title="Салбар алга">
          Заал нэмэхийн өмнө{' '}
          <Link href="/admin/branches" className="text-ink underline underline-offset-2">
            салбар нэмнэ үү
          </Link>
          .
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
                  <IconHall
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
                  <Empty title="Энэ салбарт заал алга">
                    <Link
                      href={`/admin/halls/new?branch=${b.id}`}
                      className="text-ink underline underline-offset-2"
                    >
                      Заал нэмэх
                    </Link>
                  </Empty>
                ) : (
                  <ul className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                    {rows.map((h) => (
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
                              {h.name}
                              <BrandLogos hallName={h.name} height={10} />
                              {h.locked && (
                                <IconLock
                                  size={12}
                                  className="shrink-0 text-muted"
                                  aria-label="Тасалбар олгогдсон, бүтэц түгжигдсэн"
                                />
                              )}
                            </p>
                            <p className="text-xs text-muted">
                              Дэлгэц {h.screen_width_m} × {h.screen_height_m} м
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[15px] font-semibold text-ink tabular-nums">
                              {count(h.seatCount)}
                            </p>
                            <p className="text-xs text-muted">суудал</p>
                          </div>
                        </Link>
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
