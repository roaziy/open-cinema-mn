import type { ComponentType } from 'react';
import {
  IconBuilding,
  IconCalendar,
  IconChart,
  IconClapper,
  IconDashboard,
  IconFilm,
  IconHall,
  IconQr,
  IconTicket,
  IconUsers,
} from '@/components/icons';

type Icon = ComponentType<{ size?: number; strokeWidth?: number }>;

export type NavItemDef = {
  href: string;
  label: string;
  icon: Icon;
  /** Which live number sits at the right edge. */
  count?: 'showtimes' | 'admitted';
  /** Marks the item whose children are the branches. */
  branches?: boolean;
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
      { href: '/admin', label: 'Хяналтын самбар', icon: IconDashboard },
      {
        href: '/admin/today',
        label: 'Өнөөдрийн сеанс',
        icon: IconCalendar,
        count: 'showtimes',
      },
      { href: '/admin/scans', label: 'Шалгалт', icon: IconQr, count: 'admitted' },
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
        branches: true,
      },
      { href: '/admin/halls', label: 'Заал', icon: IconHall },
      { href: '/admin/movies', label: 'Кино', icon: IconFilm },
      { href: '/admin/schedule', label: 'Үзвэр', icon: IconTicket },
    ],
  },
  {
    key: 'team',
    label: 'Баг',
    icon: IconUsers,
    items: [{ href: '/admin/staff', label: 'Ажилтнууд', icon: IconUsers }],
  },
  {
    key: 'reports',
    label: 'Тайлан',
    icon: IconChart,
    items: [{ href: '/admin/reports', label: 'Борлуулалт, дүүргэлт', icon: IconChart }],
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
