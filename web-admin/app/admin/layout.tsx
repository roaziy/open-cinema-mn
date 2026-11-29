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
  const me = { id: user.id, name: user.name, email: user.email };

  return (
    // shadcn's sidebar keeps its open/folded state in this cookie, so the server renders it right.
    <SidebarProvider
      defaultOpen={jar.get('sidebar_state')?.value !== 'false'}
      className="bg-canvas"
      style={{ '--sidebar-width': '16.5rem', '--sidebar-width-icon': '3.5rem' } as CSSProperties}
    >
      <AdminSidebar
        data={data}
        appName={APP_NAME}
        user={me}
        role={ROLE_LABEL[user.role] ?? user.role}
      />
      <SidebarInset className="min-w-0 bg-canvas">
        <div className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col px-4 pt-4 pb-12 sm:px-6 lg:px-8">
          <AdminHeader data={data} />
          <main className="flex-1 pt-6">{children}</main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
