import type { ComponentType } from 'react';
import {
  IconBuilding,
  IconChart,
  IconClapper,
  IconDashboard,
  IconFilm,
  IconHall,
  IconList,
  IconPercent,
  IconQr,
  IconTicket,
  IconTrend,
  IconUsers,
} from '@/components/icons';

type Icon = ComponentType<{ size?: number; strokeWidth?: number }>;

export type NavItemDef = {
  href: string;
  label: string;
  icon: Icon;
  /** Which live number sits at the right edge. */
  count?: 'admitted';
  /** More words that find it in search: English and older names. */
  also: string;
};

export type NavGroupDef = {
  key: string;
  label: string;
  icon: Icon;
  items: NavItemDef[];
};

export const ADMIN_NAV: NavGroupDef[] = [
  {
    key: 'today',
    label: 'Өнөөдөр',
    icon: IconDashboard,
    items: [
      {
        href: '/admin',
        label: 'Хяналтын самбар',
        icon: IconDashboard,
        also: 'dashboard home overview',
      },
      {
        href: '/admin/scans',
        label: 'Ирц',
        icon: IconQr,
        count: 'admitted',
        also: 'attendance scans check-in door entry шалгалт уншилт',
      },
    ],
  },
  {
    key: 'cinema',
    label: 'Кино театр',
    icon: IconClapper,
    items: [
      {
        href: '/admin/branches',
        label: 'Салбар',
        icon: IconBuilding,
        also: 'branches cinemas theaters locations',
      },
      {
        href: '/admin/halls',
        label: 'Танхим',
        icon: IconHall,
        also: 'halls screens rooms auditoriums seats заал',
      },
      { href: '/admin/movies', label: 'Кино', icon: IconFilm, also: 'movies films' },
      {
        href: '/admin/genres',
        label: 'Төрөл',
        icon: IconList,
        also: 'genres categories төрөл жанр',
      },
      {
        href: '/admin/trending',
        label: 'Тренд',
        icon: IconTrend,
        also: 'trending popular featured онцлох эрэлттэй',
      },
      {
        href: '/admin/schedule',
        label: 'Үзвэр',
        icon: IconTicket,
        also: 'schedule showtimes shows sessions хуваарь сеанс',
      },
    ],
  },
  {
    key: 'promo',
    label: 'Урамшуулал',
    icon: IconPercent,
    items: [
      {
        href: '/admin/coupons',
        label: 'Купон',
        icon: IconPercent,
        also: 'coupons promo codes discount хөнгөлөлт промо код',
      },
    ],
  },
  {
    key: 'team',
    label: 'Баг',
    icon: IconUsers,
    items: [
      {
        href: '/admin/staff',
        label: 'Ажилтнууд',
        icon: IconUsers,
        also: 'staff team employees users ажилтан',
      },
    ],
  },
  {
    key: 'reports',
    label: 'Тайлан',
    icon: IconChart,
    items: [
      {
        href: '/admin/reports',
        label: 'Борлуулалт, дүүргэлт',
        icon: IconChart,
        also: 'reports sales revenue occupancy analytics орлого',
      },
    ],
  },
];

export function isActive(pathname: string, href: string): boolean {
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Админ',
  staff: 'Ажилтан',
  customer: 'Хэрэглэгч',
  guest: 'Зочин',
};
