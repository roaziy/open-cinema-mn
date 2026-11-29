'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconChevronRight } from '@/components/icons';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/shadcn/collapsible';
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/shadcn/sidebar';
import type { ShellData } from '@/lib/shell-data';
import { Logo } from '../ui/Logo';
import { ADMIN_NAV, isActive, type NavItemDef } from './nav';
import { TodayCard } from './TodayCard';

/**
 * The admin sidebar (shadcn/studio dashboard shell 05): a floating card that folds to icons,
 * our nav groups inside, branches under their item, and today's fill card at the foot.
 */
export function AdminSidebar({ data, appName }: { data: ShellData; appName: string }) {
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
      className="lg:p-6 lg:pr-0 *:data-[slot=sidebar-inner]:group-data-[variant=floating]:rounded-xl"
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="gap-2.5 bg-transparent! [&>svg]:size-8" asChild>
              <Link href="/admin" onClick={done}>
                <Logo size={32} />
                <span className="truncate text-xl font-semibold">{appName}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {ADMIN_NAV.map((group) => (
          <SidebarGroup key={group.key}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) =>
                  item.branches ? (
                    <Collapsible
                      key={item.href}
                      className="group/collapsible"
                      defaultOpen={pathname.startsWith(item.href)}
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton tooltip={item.label} isActive={pathname === item.href}>
                            <item.icon />
                            <span>{item.label}</span>
                            <IconChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            <SidebarMenuSubItem>
                              <SidebarMenuSubButton asChild isActive={pathname === item.href}>
                                <Link href={item.href} onClick={done}>
                                  Бүх салбар
                                </Link>
                              </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                            {data.branches.map((b) => {
                              const href = `/admin/branches/${b.id}`;
                              return (
                                <SidebarMenuSubItem key={b.id}>
                                  <SidebarMenuSubButton
                                    asChild
                                    isActive={isActive(pathname, href)}
                                    className="justify-between"
                                  >
                                    <Link href={href} onClick={done}>
                                      <span className="truncate">{b.name}</span>
                                      {!data.failed && (
                                        <span
                                          className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${b.attention ? 'bg-warning/15 text-warning' : 'bg-primary/10'}`}
                                        >
                                          {b.showtimes}
                                        </span>
                                      )}
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  ) : (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        tooltip={item.label}
                        isActive={isActive(pathname, item.href)}
                      >
                        <Link href={item.href} onClick={done}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {count(item) !== undefined && (
                        <SidebarMenuBadge
                          className={`rounded-full tabular-nums ${item.count === 'admitted' && data.today.attention ? 'bg-warning/15 text-warning' : 'bg-primary/10'}`}
                        >
                          {count(item)}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  ),
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="group-data-[collapsible=icon]:hidden">
        <TodayCard data={data} onNavigate={done} />
      </SidebarFooter>
    </Sidebar>
  );
}
