'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { IconPlus } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Empty } from '@/components/ui/Empty';
import { Labeled, TextInput } from '@/components/ui/Inputs';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { RowMenu } from '@/components/ui/RowMenu';
import { Switch } from '@/components/ui/Switch';
import { call, messageOf } from '@/lib/client-api';
import type { AdminGenre } from '@/lib/shared';

type Editing = { genre: AdminGenre | null } | null;

export function GenresView({ genres: listed }: { genres: AdminGenre[] }) {
  const router = useRouter();
  // Alphabetical: a film's main genre is simply the one picked first, so the list has no order.
  const genres = [...listed].sort((a, b) => a.nameMn.localeCompare(b.nameMn, 'mn'));
  const [editing, setEditing] = useState<Editing>(null);
  const [nameMn, setNameMn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function openForm(genre: AdminGenre | null) {
    setNameMn(genre?.nameMn ?? '');
    setNameEn(genre?.nameEn ?? '');
    setError(null);
    setEditing({ genre });
  }
  const close = () => setEditing(null);

  function save() {
    const g = editing?.genre ?? null;
    const mn = nameMn.trim();
    const en = nameEn.trim();
    if (!mn || !en) return setError('Монгол болон англи нэрийг оруулна уу.');
    setError(null);
    start(async () => {
      try {
        if (g) {
          await call('PATCH', `/admin/genres/${g.id}`, { nameMn: mn, nameEn: en });
          toast.success('Төрөл шинэчлэгдлээ');
        } else {
          await call('POST', '/admin/genres', { nameMn: mn, nameEn: en });
          toast.success(`${mn} төрөл нэмэгдлээ`);
        }
        close();
        router.refresh();
      } catch (err) {
        setError(messageOf(err));
      }
    });
  }

  function setHidden(g: AdminGenre, hidden: boolean) {
    setListError(null);
    start(async () => {
      try {
        await call('PATCH', `/admin/genres/${g.id}`, { hidden });
        toast.success(hidden ? `${g.nameMn} нуугдлаа` : `${g.nameMn} харагдах боллоо`);
        router.refresh();
      } catch (err) {
        setListError(messageOf(err));
      }
    });
  }

  function remove(g: AdminGenre) {
    setListError(null);
    start(async () => {
      try {
        await call('DELETE', `/admin/genres/${g.id}`);
        toast.success(`${g.nameMn} устлаа`);
        router.refresh();
      } catch (err) {
        setListError(messageOf(err));
      }
    });
  }

  return (
    <>
      <PageHeader
        title="Төрөл"
        subtitle="Кинонд ашиглагдаж буй төрлийг устгах боломжгүй. Орондоо «Харагдах»-ыг унтраавал апп-д харагдахгүй болно."
        action={
          <Button variant="primary" onClick={() => openForm(null)}>
            <IconPlus size={16} aria-hidden />
            Төрөл нэмэх
          </Button>
        }
      />
      {listError && (
        <div className="mb-3">
          <Notice>{listError}</Notice>
        </div>
      )}
      {genres.length === 0 ? (
        <Empty title="Төрөл байхгүй байна">Эхний төрлөө нэмнэ үү.</Empty>
      ) : (
        <div className="highlight overflow-x-auto rounded-panel border border-hairline bg-raised">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-hairline text-xs text-muted">
                <th className="px-4 py-3 font-medium">Монгол нэр</th>
                <th className="px-4 py-3 font-medium">Англи нэр</th>
                <th className="px-4 py-3 text-right font-medium">Кино</th>
                <th className="px-4 py-3 font-medium">Харагдах</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {genres.map((g) => (
                <tr key={g.id} className={g.hidden ? 'text-muted' : undefined}>
                  <td className="px-4 py-2.5 font-medium text-ink">{g.nameMn}</td>
                  <td className="px-4 py-2.5">{g.nameEn}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{g.movieCount}</td>
                  <td className="px-4 py-2.5">
                    <Switch
                      checked={!g.hidden}
                      aria-label={`${g.nameMn} харагдах эсэх`}
                      disabled={pending}
                      onCheckedChange={(on) => setHidden(g, !on)}
                    />
                  </td>
                  <td className="px-4 py-2 text-right">
                    <RowMenu
                      label={`${g.nameMn} · үйлдлүүд`}
                      disabled={pending}
                      actions={[
                        { label: 'Засах', onSelect: () => openForm(g) },
                        {
                          label: g.hidden ? 'Харуулах' : 'Нуух',
                          onSelect: () => setHidden(g, !g.hidden),
                        },
                        {
                          label: 'Устгах',
                          destructive: true,
                          disabled: g.movieCount > 0,
                          reason: 'Кинонд ашиглагдаж байгаа тул устгах боломжгүй',
                          onSelect: () => remove(g),
                          confirm: {
                            title: `“${g.nameMn}” төрлийг устгах уу?`,
                            description:
                              'Энэ төрөл ямар ч кинонд холбогдоогүй. Устгасан төрлийг буцаах боломжгүй.',
                            action: 'Тийм, устга',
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
        open={editing !== null}
        onClose={close}
        title={editing?.genre ? 'Төрөл засах' : 'Төрөл нэмэх'}
        subtitle="Апп-д Монгол нэр харагдана, англи горимд англи нэр харагдана"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Болих
            </Button>
            <Button type="submit" form="genre-form" variant="primary" disabled={pending}>
              {pending ? 'Хадгалж байна…' : 'Хадгалах'}
            </Button>
          </>
        }
      >
        <form
          id="genre-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Labeled label="Монгол нэр" htmlFor="g-mn">
            <TextInput
              id="g-mn"
              data-autofocus
              value={nameMn}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setNameMn(e.target.value)}
            />
          </Labeled>
          <Labeled label="Англи нэр" htmlFor="g-en">
            <TextInput
              id="g-en"
              value={nameEn}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setNameEn(e.target.value)}
            />
          </Labeled>
          {error && <Notice>{error}</Notice>}
        </form>
      </Drawer>
    </>
  );
}
