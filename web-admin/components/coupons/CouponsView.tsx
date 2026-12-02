'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { IconPlus } from '@/components/icons';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Empty } from '@/components/ui/Empty';
import { DatePicker, Labeled, Select, TextInput, TimePicker } from '@/components/ui/Inputs';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { RowMenu } from '@/components/ui/RowMenu';
import { call, messageOf } from '@/lib/client-api';
import {
  type CouponStatus,
  couponStatus,
  couponUses,
  couponValue,
  STATUS_LABEL,
} from '@/lib/coupons';
import { ubInstant } from '@/lib/format';
import {
  type AdminCoupon,
  COUPON_CODE_RE,
  dotDate,
  formatMnt,
  formatUbTime,
  ubDate,
} from '@/lib/shared';

const STATUS_TONE: Record<CouponStatus, BadgeTone> = {
  active: 'success',
  disabled: 'neutral',
  expired: 'neutral',
  used_up: 'neutral',
};

const KINDS = [
  { value: 'percent', label: 'Хувь (%)' },
  { value: 'fixed', label: 'Тогтмол дүн (₮)' },
] as const;

const whole = (v: string) => /^\d+$/.test(v.trim());

export function CouponsView({ coupons }: { coupons: AdminCoupon[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [perUser, setPerUser] = useState('1');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('23:59');
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setOpen(false);
    setError(null);
  }

  function create() {
    const c = code.trim().toUpperCase();
    if (!COUPON_CODE_RE.test(c))
      return setError('Код 3–32 тэмдэгттэй, зөвхөн A–Z, 0–9 болон "-" байна.');
    if (!whole(value) || Number(value) < 1)
      return setError('Хөнгөлөлтийн утгыг бүхэл тоогоор оруулна уу.');
    if (kind === 'percent' && Number(value) > 100) return setError('Хувь хамгийн ихдээ 100 байна.');
    if (maxUses.trim() && (!whole(maxUses) || Number(maxUses) < 1))
      return setError('Нийт ашиглалтын тоо 1-ээс бага байж болохгүй.');
    if (!whole(perUser) || Number(perUser) < 1)
      return setError('Нэг хэрэглэгчийн хязгаар 1-ээс бага байж болохгүй.');
    const expiresAt = date ? ubInstant(date, time) : null;
    if (expiresAt && Date.parse(expiresAt) <= Date.now())
      return setError('Дуусах хугацаа өнгөрсөн байна.');
    setError(null);
    start(async () => {
      try {
        await call('POST', '/admin/coupons', {
          code: c,
          kind,
          value: Number(value),
          maxUses: maxUses.trim() ? Number(maxUses) : null,
          perUserLimit: Number(perUser),
          expiresAt,
        });
        toast.success(`${c} купон нэмэгдлээ`);
        setCode('');
        setValue('');
        setMaxUses('');
        setPerUser('1');
        setDate('');
        close();
        router.refresh();
      } catch (err) {
        setError(messageOf(err));
      }
    });
  }

  function toggle(c: AdminCoupon) {
    const disabled = !c.disabledAt;
    setListError(null);
    start(async () => {
      try {
        await call('PATCH', `/admin/coupons/${c.id}`, { disabled });
        toast.success(disabled ? `${c.code} идэвхгүй боллоо` : `${c.code} идэвхжлээ`);
        router.refresh();
      } catch (err) {
        setListError(messageOf(err));
      }
    });
  }

  return (
    <>
      <PageHeader
        title="Купон"
        subtitle="Худалдан авалтад хөнгөлөлт үзүүлэх код"
        action={
          <Button variant="primary" onClick={() => setOpen(true)}>
            <IconPlus size={16} aria-hidden />
            Купон нэмэх
          </Button>
        }
      />
      {listError && (
        <div className="mb-3">
          <Notice>{listError}</Notice>
        </div>
      )}
      {coupons.length === 0 ? (
        <Empty title="Купон байхгүй байна">Эхний купоноо нэмнэ үү.</Empty>
      ) : (
        <div className="highlight overflow-x-auto rounded-panel border border-hairline bg-raised">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-hairline text-xs text-muted">
                <th className="px-4 py-3 font-medium">Код</th>
                <th className="px-4 py-3 font-medium">Хөнгөлөлт</th>
                <th className="px-4 py-3 font-medium">Ашигласан</th>
                <th className="px-4 py-3 font-medium">Нэг хэрэглэгчид</th>
                <th className="px-4 py-3 font-medium">Дуусах</th>
                <th className="px-4 py-3 font-medium">Төлөв</th>
                <th className="px-4 py-3 text-right font-medium">Нийт хөнгөлсөн</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {coupons.map((c) => {
                const status = couponStatus(c);
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5">
                      <span className="rounded-tile bg-fill px-1.5 py-0.5 font-mono text-[13px] font-medium text-ink">
                        {c.code}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-body tabular-nums">{couponValue(c)}</td>
                    <td className="px-4 py-2.5 text-body tabular-nums">
                      <span>{couponUses(c)}</span>
                      {c.maxUses ? (
                        <span
                          aria-hidden
                          className="mt-1 block h-1 w-16 overflow-hidden rounded-full bg-fill"
                        >
                          <span
                            className="block h-full rounded-full bg-action"
                            style={{ width: `${Math.min(100, (c.uses / c.maxUses) * 100)}%` }}
                          />
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-body tabular-nums">{c.perUserLimit}</td>
                    <td className="px-4 py-2.5 text-body">
                      {c.expiresAt
                        ? `${dotDate(ubDate(c.expiresAt))} ${formatUbTime(c.expiresAt)}`
                        : 'Хугацаагүй'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right text-ink tabular-nums">
                      {formatMnt(c.discountTotal)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <RowMenu
                        label={`${c.code} купон · үйлдлүүд`}
                        disabled={pending}
                        actions={[
                          {
                            label: c.disabledAt ? 'Идэвхжүүлэх' : 'Идэвхгүй болгох',
                            onSelect: () => toggle(c),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Drawer
        open={open}
        onClose={close}
        title="Купон нэмэх"
        subtitle="Код үүссэний дараа утгыг нь өөрчлөх боломжгүй"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Болих
            </Button>
            <Button type="submit" form="coupon-form" variant="primary" disabled={pending}>
              {pending ? 'Нэмж байна…' : 'Нэмэх'}
            </Button>
          </>
        }
      >
        <form
          id="coupon-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <Labeled label="Код" htmlFor="c-code" hint="A–Z, 0–9, «-» · 3–32 тэмдэгт">
            <TextInput
              id="c-code"
              data-autofocus
              value={code}
              maxLength={32}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </Labeled>
          <Labeled label="Төрөл" htmlFor="c-kind">
            <Select id="c-kind" value={kind} onValueChange={setKind} options={KINDS} />
          </Labeled>
          <Labeled
            label={kind === 'percent' ? 'Хувь' : 'Дүн (₮)'}
            htmlFor="c-value"
            hint={kind === 'percent' ? '1–100' : 'Захиалгын дүнгээс хэтрэхгүй'}
          >
            <TextInput
              id="c-value"
              inputMode="numeric"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Labeled>
          <Labeled label="Нийт ашиглах тоо" htmlFor="c-max" hint="Хоосон бол хязгааргүй">
            <TextInput
              id="c-max"
              inputMode="numeric"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
            />
          </Labeled>
          <Labeled label="Нэг хэрэглэгч хэдэн удаа" htmlFor="c-per">
            <TextInput
              id="c-per"
              inputMode="numeric"
              value={perUser}
              onChange={(e) => setPerUser(e.target.value)}
            />
          </Labeled>
          <Labeled
            label="Дуусах огноо"
            htmlFor="c-date"
            hint="Хоосон бол хугацаагүй · Улаанбаатарын цагаар"
          >
            <div className="flex gap-2">
              <DatePicker id="c-date" value={date} onChange={setDate} className="flex-1" />
              {date && <TimePicker value={time} onChange={setTime} className="w-28" />}
            </div>
          </Labeled>
          {error && <Notice>{error}</Notice>}
        </form>
      </Drawer>
    </>
  );
}
