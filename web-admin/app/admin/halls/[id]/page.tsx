import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HallEditor } from '@/components/halls/HallEditor';
import { PageCrumb } from '@/components/shell/crumb';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getBranches, getHall, safely } from '@/lib/admin-data';
import { isUuid } from '@/lib/ids';

export const metadata: Metadata = { title: 'Танхимын тохиргоо' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ branch?: string }> };

export default async function HallPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { branch } = await searchParams;
  const isNew = id === 'new';
  if (!isNew && !isUuid(id)) notFound();

  const [branches, hall] = await Promise.all([
    safely(getBranches),
    isNew ? Promise.resolve(null) : safely(() => getHall(id)),
  ]);
  const title = isNew ? 'Шинэ танхим' : (hall?.name ?? 'Танхим');
  if (!branches || (!isNew && !hall)) {
    return (
      <>
        <PageHeader title={title} />
        <ErrorState message="Танхимын мэдээллийг ачаалж чадсангүй." />
      </>
    );
  }
  return (
    <>
      <PageCrumb label={title} />
      <PageHeader
        title={title}
        subtitle={
          isNew
            ? 'Параметр өөрчлөхөд суудлын зураг шууд шинэчлэгдэнэ'
            : `${branches.find((b) => b.id === hall?.branchId)?.name ?? ''} · ${hall?.seatCount ?? 0} суудал`
        }
      />
      <HallEditor
        key={hall?.id ?? 'new'}
        hall={hall}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        defaultBranchId={branch}
      />
    </>
  );
}
