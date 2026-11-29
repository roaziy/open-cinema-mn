'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { IconBuilding, IconCheck, IconSettings, IconSignOut, IconSort } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/shadcn/sidebar';
import type { ShellData } from '@/lib/shell-data';
import { Avatar } from '../ui/Avatar';
import { Logo } from '../ui/Logo';
import { ADMIN_NAV, isActive, type NavItemDef } from './nav';
import { signOut } from './sign-out';

type User = { id: string; name: string | null; email: string | null };

/** Pages that take `?branch=`: the switcher filters them in place. */
const FILTERED = ['/admin', '/admin/today', '/admin/scans', '/admin/schedule', '/admin/reports'];

const ITEM =
  'h-9 gap-2.5 px-2.5 text-[14px] font-medium text-body hover:text-ink data-[active=true]:bg-fill data-[active=true]:text-ink [&>svg]:size-[18px] group-data-[collapsible=icon]:size-9!';

/**
 * The admin sidebar: a floating card with the branch switcher on top, compact nav groups and the
 * signed-in account at the foot. Folds to icons on desktop and becomes a drawer on phones.
 */
export function AdminSidebar({
  data,
  appName,
  user,
  role,
}: {
  data: ShellData;
  appName: string;
  user: User;
  role: string;
}) {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  // A tap in the phone drawer opens the page; the drawer should get out of the way.
  const done = () => isMobile && setOpenMobile(false);

  const count = (item: NavItemDef) =>
    item.count === undefined ? undefined : data.failed ? '–' : data.today[item.count];

  return (
    <Sidebar
      variant="floating"
      collapsible="icon"
      className="lg:p-4 lg:pr-0 *:data-[slot=sidebar-inner]:group-data-[variant=floating]:rounded-panel *:data-[slot=sidebar-inner]:group-data-[variant=floating]:border-hairline *:data-[slot=sidebar-inner]:group-data-[variant=floating]:shadow-none"
    >
      <SidebarHeader className="gap-3 p-3">
        <Link
          href="/admin"
          onClick={done}
          className="focus-ring flex h-10 items-center gap-2.5 rounded-md px-1.5 group-data-[collapsible=icon]:px-0"
        >
          <Logo size={30} />
          <span className="truncate text-[19px] font-semibold tracking-[-0.01em] text-ink group-data-[collapsible=icon]:hidden">
            {appName}
          </span>
        </Link>
        <BranchSwitcher data={data} onPick={done} />
      </SidebarHeader>

      <SidebarContent className="gap-0 px-1">
        {ADMIN_NAV.map((group) => (
          <SidebarGroup key={group.key} className="py-1.5">
            <SidebarGroupLabel className="h-7 px-2.5 text-xs text-muted">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map((item) => {
                  const n = count(item);
                  const alert = item.count === 'admitted' && data.today.attention;
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        tooltip={item.label}
                        isActive={isActive(pathname, item.href)}
                        className={ITEM}
                      >
                        <Link href={item.href} onClick={done}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {n !== undefined && (
                        <SidebarMenuBadge
                          className="top-2 gap-1.5 px-1.5 text-muted"
                          title={alert ? 'Удахгүй эхлэх сеансад хэн ч ороогүй' : undefined}
                        >
                          {alert && (
                            <span aria-hidden className="size-1.5 rounded-full bg-danger" />
                          )}
                          {n}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="border-t border-hairline p-3">
        <AccountMenu user={user} role={role} />
      </SidebarFooter>
    </Sidebar>
  );
}

/** Which branch the page is looking at, and a way to look at another one. */
function BranchSwitcher({ data, onPick }: { data: ShellData; onPick: () => void }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const onDetail = pathname.match(/^\/admin\/branches\/([^/]+)/)?.[1];
  const currentId = onDetail ?? params.get('branch') ?? undefined;
  const current = data.branches.find((b) => b.id === currentId);
  const filtered = FILTERED.includes(pathname);

  const go = (id?: string) => {
    onPick();
    if (!filtered) return router.push(id ? `/admin/branches/${id}` : '/admin/branches');
    const p = new URLSearchParams(params);
    p.delete('cursor');
    if (id) p.set('branch', id);
    else p.delete('branch');
    const s = p.toString();
    router.push(s ? `${pathname}?${s}` : pathname);
  };

  const shows = current ? current.showtimes : data.today.showtimes;
  const detail = data.failed
    ? 'Мэдээлэл ачаалсангүй'
    : current
      ? `Өнөөдөр ${shows} сеанс`
      : `${data.branches.length} салбар · ${shows} сеанс`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          tooltip={current?.name ?? 'Бүх салбар'}
          className="h-13 gap-2.5 rounded-xl border border-hairline bg-fill/60 px-2 hover:bg-fill data-[state=open]:bg-fill group-data-[collapsible=icon]:border-0"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-ink ring-1 ring-ink/10 group-data-[collapsible=icon]:size-8">
            <IconBuilding size={18} />
          </span>
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate text-[14px] font-semibold text-ink">
              {current?.name ?? 'Бүх салбар'}
            </span>
            <span className="truncate text-xs text-muted">{detail}</span>
          </span>
          <IconSort size={16} className="shrink-0 text-muted" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-60"
      >
        <DropdownMenuLabel className="text-xs font-normal text-muted">
          {filtered ? 'Энэ хуудсыг салбараар харах' : 'Салбар нээх'}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => go()}>
          <span className="flex-1">Бүх салбар</span>
          {!current && <IconCheck className="text-ink" />}
        </DropdownMenuItem>
        {data.branches.map((b) => (
          <DropdownMenuItem key={b.id} onSelect={() => go(b.id)}>
            <span className="flex-1 truncate">{b.name}</span>
            <span className="text-xs text-muted tabular-nums">{b.showtimes}</span>
            {current?.id === b.id && <IconCheck className="text-ink" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The signed-in admin: account settings and the way out. */
function AccountMenu({ user, role }: { user: User; role: string }) {
  const form = useRef<HTMLFormElement>(null);
  const name = user.name ?? user.email ?? 'Админ';
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            size="lg"
            tooltip={name}
            className="h-12 gap-2.5 px-1.5 data-[state=open]:bg-fill"
          >
            <Avatar name={name} size={34} />
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="truncate text-[14px] font-semibold text-ink">{name}</span>
              <span className="truncate text-xs text-muted">
                {user.name && user.email ? user.email : role}
              </span>
            </span>
            <IconSort size={16} className="shrink-0 text-muted" />
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
        >
          <DropdownMenuLabel className="text-xs font-normal text-muted">{role}</DropdownMenuLabel>
          <DropdownMenuItem asChild>
            <Link href="/admin/account">
              <IconSettings /> Бүртгэл, нууц үг
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => form.current?.requestSubmit()}>
            <IconSignOut /> Гарах
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <form ref={form} action={signOut.bind(null, '/login')} hidden />
    </>
  );
}
