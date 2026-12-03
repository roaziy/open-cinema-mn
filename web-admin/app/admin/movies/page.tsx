import type { Metadata } from 'next';
import Link from 'next/link';
import { IconPlus } from '@/components/icons';
import { buttonClass } from '@/components/ui/Button';
import { Empty } from '@/components/ui/Empty';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Poster } from '@/components/ui/Poster';
import { RatingBadge } from '@/components/ui/RatingBadge';
import { getMovies, safely } from '@/lib/admin-data';
import type { AdminMovie } from '@/lib/shared';

export const metadata: Metadata = { title: 'Кино' };

const GROUPS: { status: AdminMovie['status']; title: string; empty: string }[] = [
  { status: 'now', title: 'Үзүүлж байгаа', empty: 'Одоо үзүүлж буй кино алга.' },
  { status: 'soon', title: 'Удахгүй', empty: 'Удахгүй гарах кино алга.' },
  { status: 'archived', title: 'Архив', empty: '' },
];

/** "11/14 нээлт", or "12/18-нд гарна" for a film that is not out yet. */
function releaseNote(m: AdminMovie): string {
  const md = m.releaseDate.slice(5).replace('-', '/');
  return m.status === 'soon' ? `${md}-нд гарна` : `${md} нээлт`;
}

export default async function MoviesPage() {
  const movies = await safely(getMovies);
  const add = (
    <Link href="/admin/movies/new" className={buttonClass('primary')}>
      <IconPlus size={16} aria-hidden />
      Шинэ кино
    </Link>
  );

  if (!movies) {
    return (
      <>
        <PageHeader title="Кино" action={add} />
        <ErrorState message="Киноны жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Кино" subtitle={`Нийт ${movies.length} кино`} action={add} />
      <div className="space-y-8">
        {GROUPS.map((g) => {
          const rows = movies.filter((m) => m.status === g.status);
          if (rows.length === 0 && !g.empty) return null;
          return (
            <section key={g.status} aria-labelledby={`g-${g.status}`}>
              <h2
                id={`g-${g.status}`}
                className="mb-3 flex items-baseline gap-2 text-[15px] font-semibold text-ink"
              >
                {g.title}
                <span className="text-[13px] font-normal text-muted tabular-nums">
                  {rows.length}
                </span>
              </h2>
              {rows.length === 0 ? (
                <Empty title={g.empty} />
              ) : (
                <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                  {rows.map((m) => (
                    <li key={m.id}>
                      <Link
                        href={`/admin/movies/${m.id}`}
                        className="focus-ring group block rounded-card"
                      >
                        <Poster
                          src={m.posterUrl}
                          title={m.title}
                          tone={m.tone}
                          className="aspect-[2/3] w-full rounded-panel border border-hairline transition duration-200 group-hover:-translate-y-0.5 group-hover:border-ink/25"
                        />
                        <div className="mt-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink transition-colors group-hover:text-action">
                              {m.title}
                            </p>
                            <p className="flex items-center gap-1.5 text-xs text-muted">
                              <RatingBadge rating={m.ageRating} />
                              <span className="truncate tabular-nums">
                                {m.durationMin} мин · {releaseNote(m)}
                              </span>
                            </p>
                          </div>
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
    </>
  );
}
