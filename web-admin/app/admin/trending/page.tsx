import type { Metadata } from 'next';
import { TrendingView } from '@/components/trending/TrendingView';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getMovies, getTrending, safely } from '@/lib/admin-data';

export const metadata: Metadata = { title: 'Тренд' };

export default async function TrendingPage() {
  const [trending, movies] = await Promise.all([safely(getTrending), safely(getMovies)]);
  if (!trending || !movies) {
    return (
      <>
        <PageHeader title="Тренд" />
        <ErrorState message="Трендийн тохиргоог ачаалж чадсангүй." />
      </>
    );
  }
  return (
    <TrendingView
      trending={trending}
      movies={movies
        .filter((m) => m.status !== 'archived')
        .map((m) => ({ id: m.id, title: m.title, posterUrl: m.posterUrl, tone: m.tone }))}
    />
  );
}
