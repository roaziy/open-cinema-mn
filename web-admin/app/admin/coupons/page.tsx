import type { Metadata } from 'next';
import { CouponsView } from '@/components/coupons/CouponsView';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { getCoupons, safely } from '@/lib/admin-data';

export const metadata: Metadata = { title: 'Купон' };

export default async function CouponsPage() {
  const coupons = await safely(getCoupons);
  if (!coupons) {
    return (
      <>
        <PageHeader title="Купон" />
        <ErrorState message="Купоны жагсаалтыг ачаалж чадсангүй." />
      </>
    );
  }
  return <CouponsView coupons={coupons} />;
}
