import { cookies } from 'next/headers';
import type { CSSProperties, ReactNode } from 'react';
import { SidebarInset, SidebarProvider } from '@/components/shadcn/sidebar';
import { AdminHeader } from '@/components/shell/AdminHeader';
import { AdminSidebar } from '@/components/shell/AdminSidebar';
import { ROLE_LABEL } from '@/components/shell/nav';
import { APP_NAME } from '@/lib/env';
import { requireRole } from '@/lib/session';
import { loadAdminShellData } from '@/lib/shell-data';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireRole('admin');
  const [data, jar] = await Promise.all([loadAdminShellData(), cookies()]);
  const me = { id: user.id, name: user.name, email: user.email, role: user.role };

  return (
    // shadcn's sidebar keeps its open/folded state in this cookie, so the server renders it right.
    <SidebarProvider
      defaultOpen={jar.get('sidebar_state')?.value !== 'false'}
      className="bg-canvas"
      style={{ '--sidebar-width': '17.5rem', '--sidebar-width-icon': '3.5rem' } as CSSProperties}
    >
      <AdminSidebar data={data} appName={APP_NAME} />
      <SidebarInset className="min-w-0 bg-canvas py-6">
        <AdminHeader user={me} role={ROLE_LABEL[user.role] ?? user.role} data={data} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
