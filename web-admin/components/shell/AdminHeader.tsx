'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Dialog } from 'radix-ui';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconCheck,
  IconChevronDown,
  IconDesktop,
  IconHome,
  IconMoon,
  IconPanelClose,
  IconPanelOpen,
  IconSearch,
  IconSettings,
  IconSignOut,
  IconSun,
} from '@/components/icons';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/shadcn/breadcrumb';
import { Button } from '@/components/shadcn/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { useSidebar } from '@/components/shadcn/sidebar';
import { call } from '@/lib/client-api';
import { matches } from '@/lib/search';
import type { AdminHall, AdminMovie } from '@/lib/shared';
import type { ShellData } from '@/lib/shell-data';
import { cn } from '@/lib/utils';
import { Avatar } from '../ui/Avatar';
import { usePageCrumb } from './crumb';
import { ADMIN_NAV, isActive } from './nav';
import { signOut } from './sign-out';

type User = { id: string; name: string | null; email: string | null };

/**
 * The admin top bar: fold/open the sidebar and where you are on the left, jump anywhere (⌘K) in
 * the middle, the colour mode and the account on the right.
 */
export function AdminHeader({ data, user, role }: { data: ShellData; user: User; role: string }) {
  return (
    <header className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <MenuTrigger />
        <Trail data={data} />
      </div>
      {/* A wrapper, so the middle column stays put when the bar is hidden on phones. */}
      <div>
        <SearchDialog data={data} />
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Хайх"
          className="size-9 shrink-0 rounded-tile border border-hairline bg-raised text-body shadow-none hover:bg-fill hover:text-ink md:hidden"
          onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH))}
        >
          <IconSearch />
        </Button>
        <ThemeMenu />
        <AccountMenu user={user} role={role} />
      </div>
    </header>
  );
}

/** The steps after the section menu; their place is their identity. */
const STEPS = ['page', 'item'];

/**
 * Where you are, after shadcn studio's Breadcrumb 8 (an outlined bar with a home icon) with the
 * section as Breadcrumb 7's menu of its pages. Phones show only the last step.
 */
function Trail({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const named = usePageCrumb();
  const group = ADMIN_NAV.find((g) => g.items.some((i) => isActive(pathname, i.href)));
  const item = group?.items.find((i) => isActive(pathname, i.href));
  const deeper = item !== undefined && pathname !== item.href;
  const id = pathname.split('/')[3];
  const open = deeper ? (data.branches.find((b) => b.id === id)?.name ?? named) : null;
  type Step = { label: string; href?: string; icon?: (typeof ADMIN_NAV)[number]['icon'] };
  const tail: Step[] = [];
  if (item) tail.push({ label: item.label, href: deeper ? item.href : undefined, icon: item.icon });
  if (open) tail.push({ label: open });
  if (pathname === '/admin/account') tail.push({ label: 'Миний бүртгэл' });
  // An open item (a hall, a movie) gets the room: the steps before it shrink to their icons,
  // their names kept for hover and screen readers. Read from the address, so the trail does not
  // jump when the item's name arrives.
  const compact = deeper;

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="h-9 flex-nowrap gap-2 whitespace-nowrap rounded-tile border border-hairline bg-raised px-3 text-[13px] text-muted sm:gap-2">
        <BreadcrumbItem className="hidden md:inline-flex">
          <BreadcrumbLink asChild className="hover:text-ink">
            <Link href="/admin">
              <IconHome className="size-4" />
              <span className="sr-only">Хяналтын самбар</span>
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        {group && (
          <>
            <BreadcrumbSeparator className="hidden md:block" />
            <BreadcrumbItem className="hidden shrink-0 md:inline-flex">
              <DropdownMenu>
                <DropdownMenuTrigger
                  title={compact ? group.label : undefined}
                  className="focus-ring flex items-center gap-1 rounded-sm hover:text-ink data-[state=open]:text-ink"
                >
                  {compact ? <group.icon size={16} /> : group.label}
                  {compact && <span className="sr-only">{group.label}</span>}
                  <IconChevronDown className="size-3.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="min-w-48">
                  {group.items.map((i) => (
                    <DropdownMenuItem key={i.href} asChild>
                      <Link href={i.href}>
                        <i.icon size={16} />
                        <span className="flex-1">{i.label}</span>
                        {i === item && <IconCheck className="text-ink" />}
                      </Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
          </>
        )}
        {tail.map((c, i) => {
          const last = i === tail.length - 1;
          return (
            <Fragment key={STEPS[i]}>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem className={cn(last ? 'min-w-0' : 'hidden shrink-0 md:inline-flex')}>
                {last ? (
                  <BreadcrumbPage className="truncate font-medium text-ink">
                    {c.label}
                  </BreadcrumbPage>
                ) : c.href ? (
                  <BreadcrumbLink asChild className="hover:text-ink">
                    {compact && c.icon ? (
                      <Link href={c.href} title={c.label}>
                        <c.icon size={16} />
                        <span className="sr-only">{c.label}</span>
                      </Link>
                    ) : (
                      <Link href={c.href}>{c.label}</Link>
                    )}
                  </BreadcrumbLink>
                ) : (
                  <span>{c.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function MenuTrigger() {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  const shown = isMobile ? openMobile : open;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      aria-label={shown ? 'Цэсийг хураах' : 'Цэс нээх'}
      aria-expanded={shown}
      className="size-9 shrink-0 rounded-tile border border-hairline bg-raised text-body shadow-none hover:bg-fill hover:text-ink"
    >
      {shown ? <IconPanelClose /> : <IconPanelOpen />}
    </Button>
  );
}

/** Light, dark or follow the system. */
function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  // The stored choice is only known in the browser: render a neutral icon until then.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const Icon = !ready || theme === 'system' ? IconDesktop : theme === 'dark' ? IconMoon : IconSun;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Өнгөний горим"
          className="size-9 shrink-0 rounded-tile border border-hairline bg-raised text-body shadow-none hover:bg-fill hover:text-ink"
        >
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Өнгөний горим</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={ready ? theme : undefined} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <IconSun /> Цайвар
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <IconMoon /> Бараан
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <IconDesktop /> Системийн дагуу
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** `keys` are what the query is matched against. */
/** The signed-in admin: who it is, account settings and the way out. */
function AccountMenu({ user, role }: { user: User; role: string }) {
  const form = useRef<HTMLFormElement>(null);
  const name = user.name ?? user.email ?? 'Админ';
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Бүртгэл: ${name}`}
            className="focus-ring shrink-0 rounded-full"
          >
            <Avatar name={name} size={36} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
            <span className="truncate text-sm font-semibold text-ink">{name}</span>
            <span className="truncate text-xs text-muted">
              {user.name && user.email ? `${user.email} · ${role}` : role}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/admin/account">
              <IconSettings /> Бүртгэл, нууц үг
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => form.current?.requestSubmit()}>
            <IconSignOut /> Гарах
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <form ref={form} action={signOut.bind(null, '/login')} hidden />
    </>
  );
}

type Hit = { href: string; label: string; group: string; keys: string[] };

/** The narrow-screen search icon sits in the right group; it opens the same dialog. */
const OPEN_SEARCH = 'oc:open-search';

/** Jump to any admin page, branch, movie or hall by name; ⌘K / Ctrl+K opens it. */
function SearchDialog({ data }: { data: ShellData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [more, setMore] = useState<Hit[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const show = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_SEARCH, show);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_SEARCH, show);
    };
  }, []);

  // Movies and halls are fetched each time the dialog opens, so new ones show up without a reload.
  useEffect(() => {
    if (!open) return;
    let live = true;
    const branch = new Map(data.branches.map((b) => [b.id, b.name]));
    Promise.all([
      call<AdminMovie[]>('GET', '/admin/movies'),
      call<AdminHall[]>('GET', '/admin/halls'),
    ]).then(
      ([movies, halls]) =>
        live &&
        setMore([
          ...movies.map((m) => ({
            href: `/admin/movies/${m.id}`,
            label: m.title,
            group: m.status === 'archived' ? 'Кино · архив' : 'Кино',
            keys: [m.title],
          })),
          ...halls
            .filter((h) => !h.retired)
            .map((h) => ({
              href: `/admin/halls/${h.id}`,
              label: h.name,
              group: `Танхим · ${branch.get(h.branchId) ?? ''}`,
              keys: [h.name],
            })),
        ]),
      // ponytail: pages and branches still search if this fails; nothing to tell.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [open, data.branches]);

  const pages = useMemo<Hit[]>(
    () => [
      ...ADMIN_NAV.flatMap((g) =>
        g.items.map((i) => ({
          href: i.href,
          label: i.label,
          group: g.label,
          keys: [i.label, g.label, i.also],
        })),
      ),
      ...data.branches.map((b) => ({
        href: `/admin/branches/${b.id}`,
        label: b.name,
        group: 'Салбар',
        keys: [b.name],
      })),
    ],
    [data.branches],
  );
  // Latin or Cyrillic, Mongolian or English: "tailan", "Тайлан" and "reports" all find the page.
  // Movies and halls join in once something is typed; the empty list stays the page map.
  const hits = (query.trim() ? [...pages, ...more] : pages).filter((h) =>
    matches(query, ...h.keys),
  );

  const go = (href: string) => {
    setOpen(false);
    setQuery('');
    router.push(href);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="focus-ring hidden h-9 w-40 items-center gap-1.5 rounded-tile border border-hairline bg-raised px-2.5 text-[13px] text-muted transition-colors hover:text-ink md:flex lg:w-52"
        >
          <IconSearch className="size-3.5" />
          <span className="flex-1 text-left">Хайх…</span>
          <kbd className="rounded-[5px] border border-hairline bg-fill px-1.5 text-[11px] text-muted">
            ⌘K
          </kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-[15vh] left-1/2 z-50 w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-panel border bg-raised shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <Dialog.Title className="sr-only">Хайх</Dialog.Title>
          <Dialog.Description className="sr-only">
            Хуудас эсвэл салбарын нэрээр хайна
          </Dialog.Description>
          <form
            className="flex items-center gap-2 border-b px-4"
            onSubmit={(e) => {
              e.preventDefault();
              const first = hits[0];
              if (first) go(first.href);
            }}
          >
            <IconSearch className="size-4 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Хуудас, салбар хайх"
              className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted"
            />
          </form>
          <ul className="max-h-80 overflow-y-auto p-2">
            {hits.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted">
                <p>{query.trim() ? `“${query.trim()}” олдсонгүй` : 'Олдсонгүй'}</p>
                <p className="mt-1 text-xs">Хуудас, салбар, кино, танхимын нэрээр хайна</p>
              </li>
            ) : (
              hits.map((h) => (
                <li key={h.href}>
                  <button
                    type="button"
                    onClick={() => go(h.href)}
                    className="focus-ring flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-fill"
                  >
                    <span className="truncate">{h.label}</span>
                    <span className="shrink-0 text-xs text-muted">{h.group}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
