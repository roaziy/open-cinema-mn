import { redirect } from 'next/navigation';
import { isUuid } from '@/lib/ids';

type Props = { searchParams: Promise<{ branch?: string }> };

/** Merged into the attendance page; old links and bookmarks land there. */
export default async function TodayPage({ searchParams }: Props) {
  const { branch } = await searchParams;
  redirect(isUuid(branch) ? `/admin/scans?branch=${branch}` : '/admin/scans');
}
