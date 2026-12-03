import Link from 'next/link';
import { IconHome, IconSearch } from '@/components/icons';
import { buttonClass } from '@/components/ui/Button';
import { PageFallback } from '@/components/ui/PageFallback';

export default function AdminNotFound() {
  return (
    <PageFallback
      icon={IconSearch}
      title="Хуудас олдсонгүй"
      actions={
        <Link href="/admin" className={buttonClass('primary')}>
          <IconHome size={16} aria-hidden />
          Хяналтын самбар
        </Link>
      }
    >
      <p>
        Холбоос буруу, эсвэл энэ зүйл устсан байна. Дээд талын хайлтаар (⌘K) хэрэгтэй хуудсаа
        олоорой.
      </p>
    </PageFallback>
  );
}
