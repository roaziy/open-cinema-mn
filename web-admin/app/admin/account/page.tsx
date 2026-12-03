import type { Metadata } from 'next';
import { PasswordForm } from '@/components/account/PasswordForm';
import { ROLE_LABEL } from '@/components/shell/nav';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { getUser } from '@/lib/session';

export const metadata: Metadata = { title: 'Миний бүртгэл' };

export default async function AccountPage() {
  const user = await getUser();
  const name = user.name ?? user.email ?? 'Админ';
  return (
    <>
      <PageHeader title="Миний бүртгэл" subtitle="Профайл болон нууц үг" />
      <div className="space-y-4">
        <section
          aria-labelledby="profile-h"
          className="highlight max-w-lg rounded-panel border border-hairline bg-raised p-5"
        >
          <h2 id="profile-h" className="mb-4 text-[15px] font-semibold text-ink">
            Профайл
          </h2>
          <div className="flex items-center gap-3">
            <Avatar name={name} size={40} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{name}</p>
              {user.email && user.email !== name && (
                <p className="truncate text-[13px] text-muted">{user.email}</p>
              )}
            </div>
            <Badge tone="info">{ROLE_LABEL[user.role] ?? user.role}</Badge>
          </div>
        </section>
        <PasswordForm />
      </div>
    </>
  );
}
