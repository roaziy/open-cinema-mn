import type { Metadata } from 'next';
import { GenresView } from '@/components/genres/GenresView';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getGenres, safely } from '@/lib/admin-data';

export const metadata: Metadata = { title: 'Төрөл' };

export default async function GenresPage() {
  const genres = await safely(getGenres);
  if (!genres) {
    return (
      <>
        <PageHeader title="Төрөл" />
        <ErrorState message="Төрлийн жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  return <GenresView genres={genres} />;
}
