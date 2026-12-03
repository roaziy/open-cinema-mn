import type { Metadata } from 'next';
import Link from 'next/link';
import { GuestNotice } from '@/components/guest/GuestNotice';
import { buttonClass } from '@/components/ui/Button';

export const metadata: Metadata = { title: 'Хуудас олдсонгүй' };

export default function NotFound() {
  return (
    <GuestNotice title="Хуудас олдсонгүй">
      <p>Холбоос буруу эсвэл энэ хуудас байхгүй болсон байна.</p>
      <Link href="/" className={`${buttonClass('primary')} self-start`}>
        Нүүр хуудас
      </Link>
    </GuestNotice>
  );
}
