import type { Metadata } from 'next';
import Link from 'next/link';
import { IconHall, IconLock, IconPlus } from '@/components/icons';
import { HallName } from '@/components/ui/BrandLogos';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Photo } from '@/components/ui/Photo';
import { getBranches, getHalls, safely } from '@/lib/admin-data';
import { count } from '@/lib/format';

export const metadata: Metadata = { title: 'Заал' };

export default async function HallsPage() {
  const [branches, everyHall] = await Promise.all([safely(getBranches), safely(() => getHalls())]);
  const add = (
    <Link href="/admin/halls/new" className={buttonClass('primary')}>
      <IconPlus size={16} aria-hidden />
      Шинэ заал
    </Link>
  );
  if (!branches || !everyHall) {
    return (
      <>
        <PageHeader title="Заал" action={add} />
        <ErrorState message="Заалын жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  const halls = everyHall.filter((h) => !h.retired);
  const retired = everyHall.filter((h) => h.retired);
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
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
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                    {rows.map((h) => (
                      <li key={h.id}>
                        <Link
                          href={`/admin/halls/${h.id}`}
                          className="focus-ring highlight group block overflow-hidden rounded-panel border border-hairline bg-raised transition-colors hover:border-ink/15"
                        >
                          <div className="relative overflow-hidden border-b border-hairline">
                            <Photo
                              of={h}
                              icon={IconHall}
                              className="aspect-[16/10] w-full transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                            />
                            {h.locked && (
                              <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                                <IconLock
                                  size={12}
                                  aria-label="Тасалбар олгогдсон, бүтэц түгжигдсэн"
                                />
                              </span>
                            )}
                          </div>
                          <div className="space-y-0.5 p-3">
                            <p className="truncate text-sm font-medium text-ink">
                              <HallName name={h.name} />
                            </p>
                            <p className="flex justify-between gap-2 text-xs text-muted tabular-nums">
                              <span>{count(h.seatCount)} суудал</span>
                              <span>
                                {h.screen_width_m} × {h.screen_height_m} м
                              </span>
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {retired.length > 0 && (
            <section aria-labelledby="retired-halls">
              <h2 id="retired-halls" className="mb-1.5 text-[13px] font-medium text-muted">
                Ашиглалтаас гарсан
              </h2>
              <ul className="text-[13px] text-muted">
                {retired.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={`/admin/halls/${h.id}`}
                      className="focus-ring inline-block rounded py-1 hover:text-ink"
                    >
                      {h.name} · {branchName.get(h.branchId) ?? ''}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
