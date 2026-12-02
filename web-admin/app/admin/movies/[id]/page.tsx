import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MovieEditor } from '@/components/movies/MovieEditor';
import { PageCrumb } from '@/components/shell/crumb';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getGenres, getMovie, safely } from '@/lib/admin-data';
import { isUuid } from '@/lib/ids';

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: 'Киноны мэдээлэл' };

export default async function MoviePage({ params }: Props) {
  const { id } = await params;
  // Without the list the picker is empty but the film's own genres are still saved as they were.
  const genres = (await safely(getGenres)) ?? [];
  if (id === 'new') {
    return (
      <>
        <PageCrumb label="Шинэ кино" />
        <PageHeader title="Шинэ кино" subtitle="Постер оруулахад өнгийг автоматаар санал болгоно" />
        <MovieEditor movie={null} genres={genres} />
      </>
    );
  }
  if (!isUuid(id)) notFound();
  const movie = await safely(() => getMovie(id));
  if (!movie) {
    return (
      <>
        <PageHeader title="Киноны мэдээлэл" />
        <ErrorState message="Киноны мэдээллийг ачаалж чадсангүй." />
      </>
    );
  }
  return (
    <>
      <PageCrumb label={movie.title} />
      <PageHeader title={movie.title} subtitle="Киноны мэдээлэл, постер, өнгө" />
      <MovieEditor movie={movie} genres={genres} />
    </>
  );
}
