'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { IconPlus } from '@/components/icons';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Empty } from '@/components/ui/Empty';
import { Labeled, Select, TextInput } from '@/components/ui/Inputs';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { RowMenu } from '@/components/ui/RowMenu';
import { call, messageOf } from '@/lib/client-api';
import { type AdminStaff, normalizePhone } from '@/lib/shared';

/** +97695983087 as "+976 9598 3087", the country code in muted type. */
function Phone({ value }: { value: string | null }) {
  if (!value) return <>—</>;
  const m = /^\+976(\d{4})(\d{4})$/.exec(value);
  if (!m) return <>{value}</>;
  return (
    <>
      <span className="text-muted">+976 </span>
      {m[1]} {m[2]}
    </>
  );
}

type Branch = { id: string; name: string };

export function StaffView({ staff, branches }: { staff: AdminStaff[]; branches: Branch[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setOpen(false);
    setError(null);
  }

  function create() {
    if (!name.trim()) return setError('Нэрийг оруулна уу.');
    if (!normalizePhone(phone))
      return setError('Утасны дугаар буруу байна. 8 оронтой дугаар оруулна уу.');
    if (!branchId) return setError('Салбараа сонгоно уу.');
    setError(null);
    start(async () => {
      try {
        await call('POST', '/admin/staff', {
          name: name.trim(),
          phone,
          branchId,
        });
        toast.success(`${name.trim()} нэмэгдлээ`);
        setName('');
        setPhone('');
        close();
        router.refresh();
      } catch (err) {
        setError(messageOf(err));
      }
    });
  }

  function remove(id: string) {
    setListError(null);
    start(async () => {
      try {
        await call('DELETE', `/admin/staff/${id}`);
        toast.success('Ажилтныг хаслаа');
        router.refresh();
      } catch (err) {
        setListError(messageOf(err));
      }
    });
  }

  return (
    <>
      <PageHeader
        title="Ажилтнууд"
        subtitle="Билет шалгах ажилтан утасны дугаараар OTP кодоор нэвтэрнэ"
        action={
          <Button variant="primary" onClick={() => setOpen(true)} disabled={branches.length === 0}>
            <IconPlus size={16} aria-hidden />
            Ажилтан нэмэх
          </Button>
        }
      />
      {listError && (
        <div className="mb-3">
          <Notice>{listError}</Notice>
        </div>
      )}
      {staff.length === 0 ? (
        <Empty title="Ажилтан бүртгэгдээгүй байна">
          {branches.length === 0
            ? 'Эхлээд салбар нэмнэ үү.'
            : 'Утасны дугаараар эхний ажилтнаа нэмнэ үү.'}
        </Empty>
      ) : (
        <div className="highlight overflow-x-auto rounded-panel border border-hairline bg-raised">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-hairline text-xs text-muted">
                <th className="px-4 py-3 font-medium">Ажилтан</th>
                <th className="px-4 py-3 font-medium">Утас</th>
                <th className="px-4 py-3 font-medium">Салбар</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <Avatar name={s.name} size={32} />
                      <span className="font-medium text-ink">{s.name ?? 'Нэргүй'}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-body tabular-nums">
                    <Phone value={s.phone} />
                  </td>
                  <td className="px-4 py-2.5">
                    {s.branchId ? (
                      <span className="text-body">{s.branchName}</span>
                    ) : (
                      <span className="text-muted">Салбаргүй</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <RowMenu
                      label={`${s.name ?? 'Ажилтан'} · үйлдлүүд`}
                      disabled={pending}
                      actions={[
                        {
                          label: 'Эрх хасах',
                          destructive: true,
                          onSelect: () => remove(s.id),
                          confirm: {
                            title: 'Эрх хасах уу?',
                            description: `${s.name ?? 'Энэ ажилтан'} хаалганы апп руу нэвтрэх эрхээ алдана. Дараа нь дахин нэмж болно.`,
                            action: 'Эрх хасах',
                          },
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={open}
        onClose={close}
        title="Ажилтан нэмэх"
        subtitle="Утасны дугаараар нэвтрэх эрх олгоно"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Болих
            </Button>
            <Button type="submit" form="staff-form" variant="primary" disabled={pending}>
              {pending ? 'Нэмж байна…' : 'Нэмэх'}
            </Button>
          </>
        }
      >
        <form
          id="staff-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <Labeled label="Нэр" htmlFor="s-name">
            <TextInput
              id="s-name"
              data-autofocus
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
            />
          </Labeled>
          <Labeled label="Утасны дугаар" htmlFor="s-phone" hint="Жишээ нь 99112233">
            <TextInput
              id="s-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Labeled>
          <Labeled label="Салбар" htmlFor="s-branch">
            <Select
              id="s-branch"
              value={branchId}
              onValueChange={setBranchId}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          </Labeled>
          {error && <Notice>{error}</Notice>}
        </form>
      </Drawer>
    </>
  );
}
