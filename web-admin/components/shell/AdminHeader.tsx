'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Dialog } from 'radix-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconDesktop,
  IconMoon,
  IconPanelClose,
  IconPanelOpen,
  IconSearch,
  IconSettings,
  IconSignOut,
  IconSun,
} from '@/components/icons';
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
import type { ShellData } from '@/lib/shell-data';
import { Avatar } from '../ui/Avatar';
import { ADMIN_NAV } from './nav';
import { signOut } from './sign-out';

type User = { id: string; name: string | null; email: string | null; role: string };

/** The admin top bar (shadcn/studio dashboard shell 05), on the page itself: no colour band. */
export function AdminHeader({ user, role, data }: { user: User; role: string; data: ShellData }) {
  const name = user.name ?? user.email ?? 'Админ';
  return (
    <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-6 px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-4">
        <MenuTrigger />
        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-lg font-semibold text-ink">
            Сайн байна уу, {firstName(name)}
          </p>
          <p className="truncate text-muted md:max-lg:hidden">Удирдлагын самбарт тавтай морил</p>
        </div>
      </div>
      <SearchDialog data={data} />
      <div className="flex items-center gap-1.5">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Хайх"
          className="xl:hidden"
          onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH))}
        >
          <IconSearch />
        </Button>
        <ThemeMenu />
        <ProfileMenu user={user} name={name} role={role} />
      </div>
    </header>
  );
}

function firstName(name: string): string {
  return name.includes('@') ? name : (name.split(' ')[0] ?? name);
}

function MenuTrigger() {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  const shown = isMobile ? openMobile : open;
  return (
    <Button
      variant="outline"
      size="icon"
      onClick={toggleSidebar}
      aria-label={shown ? 'Цэсийг хураах' : 'Цэс нээх'}
      aria-expanded={shown}
      className="shrink-0 bg-raised shadow-none"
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
        <Button variant="ghost" size="icon" aria-label="Өнгөний горим">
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

function ProfileMenu({ user, name, role }: { user: User; name: string; role: string }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Миний бүртгэл" className="size-9.5">
            <Avatar seed={user.id} name={name} size={36} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex items-center gap-3 py-2.5 font-normal">
            <Avatar seed={user.id} name={name} size={40} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{name}</p>
              <p className="truncate text-sm text-muted">
                {role}
                {user.name && user.email ? ` · ${user.email}` : ''}
              </p>
            </div>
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

type Hit = { href: string; label: string; group: string };

/** The narrow-screen search icon sits in the right group; it opens the same dialog. */
const OPEN_SEARCH = 'oc:open-search';

/** Jump to any admin page or branch by name; ⌘K / Ctrl+K opens it. */
function SearchDialog({ data }: { data: ShellData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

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

  const all = useMemo<Hit[]>(
    () => [
      ...ADMIN_NAV.flatMap((g) =>
        g.items.map((i) => ({ href: i.href, label: i.label, group: g.label })),
      ),
      ...data.branches.map((b) => ({
        href: `/admin/branches/${b.id}`,
        label: b.name,
        group: 'Салбар',
      })),
    ],
    [data.branches],
  );
  const q = query.trim().toLowerCase();
  const hits = q ? all.filter((h) => h.label.toLowerCase().includes(q)) : all;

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
          className="focus-ring hidden min-w-60 items-center gap-2 rounded-md border bg-raised px-3 py-2 text-sm text-muted transition-colors hover:text-ink xl:flex"
        >
          <IconSearch className="size-4" />
          <span className="flex-1 text-left">Хайх…</span>
          <kbd className="rounded border px-1.5 text-xs">⌘K</kbd>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-[15vh] left-1/2 z-50 w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border bg-raised shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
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
              <li className="px-3 py-6 text-center text-sm text-muted">Олдсонгүй</li>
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
