'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RowMenu } from '@/components/ui/RowMenu';
import { SaveBar } from '@/components/ui/SaveBar';
import { CallError, call, messageOf } from '@/lib/client-api';
import type { AdminGenre, AdminMovie } from '@/lib/shared';
import { suggestTone } from '@/lib/tone';
import { ImagePicker } from './ImagePicker';
import { MovieFields } from './MovieFields';
import { MoviePreview } from './MoviePreview';
import { type Form, initialForm, toBody } from './movieForm';

export function MovieEditor({ movie, genres }: { movie: AdminMovie | null; genres: AdminGenre[] }) {
  const router = useRouter();
  const [f, setF] = useState<Form>(() => initialForm(movie));
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [deleteBlocked, setDeleteBlocked] = useState(false);
  const [pending, start] = useTransition();

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setSaved(false);
    setF((old) => ({ ...old, [k]: v }));
  };
  const uploading = uploads > 0;
  const onBusy = (busy: boolean) => setUploads((n) => n + (busy ? 1 : -1));

  async function onPoster(url: string, file: File) {
    set('posterUrl', url);
    // The film colour (seat-view screen glow, Wallet pass, placeholders) comes from the poster.
    try {
      set('tone', await suggestTone(file));
    } catch {
      /* keeps the previous colour */
    }
  }

  function save() {
    const r = toBody(f);
    if (!r.ok) return setErrors(r.problems);
    setErrors([]);
    start(async () => {
      try {
        if (movie) {
          await call('PATCH', `/admin/movies/${movie.id}`, r.body);
          setSaved(true);
          router.refresh();
        } else {
          const created = await call<AdminMovie>('POST', '/admin/movies', r.body);
          toast.success('Кино нэмлээ');
          router.replace(`/admin/movies/${created.id}`);
        }
      } catch (err) {
        setErrors([messageOf(err)]);
      }
    });
  }

  function remove() {
    if (!movie) return;
    start(async () => {
      try {
        await call('DELETE', `/admin/movies/${movie.id}`);
        toast.success(`“${movie.title}” устлаа`);
        router.replace('/admin/movies');
      } catch (err) {
        if (err instanceof CallError && err.code === 'in_use') setDeleteBlocked(true);
        else setErrors([messageOf(err)]);
      }
    });
  }

  function archive() {
    if (!movie) return;
    start(async () => {
      try {
        await call('PATCH', `/admin/movies/${movie.id}`, { status: 'archived' });
        toast.success(`“${movie.title}” архивт орлоо`);
        router.replace('/admin/movies');
      } catch (err) {
        setErrors([messageOf(err)]);
      }
    });
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!uploading) save();
        }}
      >
        <MovieFields f={f} set={set} genres={genres} />

        <section className="highlight space-y-4 rounded-panel border border-hairline bg-raised p-5">
          <h2 className="text-[15px] font-semibold text-ink">Зураг</h2>
          <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
            <ImagePicker
              label="Постер"
              url={f.posterUrl || null}
              aspect="aspect-[2/3]"
              onUploaded={onPoster}
              onError={(m) => setErrors([m])}
              onBusy={onBusy}
            />
            <div className="space-y-4">
              <div className="space-y-1.5">
                <ImagePicker
                  label="Баннер (заавал биш)"
                  url={f.backdropUrl || null}
                  aspect="aspect-[16/7]"
                  onUploaded={(url) => set('backdropUrl', url)}
                  onError={(m) => setErrors([m])}
                  onBusy={onBusy}
                />
                <p className="text-[13px] text-muted">
                  Хэвтээ зураг, 1920×840 орчим. Apple Wallet тасалбарын дээд хэсэг болон апп-ын арын
                  зурагт харагдана. Байхгүй бол постерыг ашиглана.
                </p>
              </div>
              <div className="space-y-1.5">
                <ImagePicker
                  label="Лого"
                  url={f.logoUrl || null}
                  aspect="aspect-[16/5]"
                  alpha
                  onUploaded={(url) => set('logoUrl', url)}
                  onError={(m) => setErrors([m])}
                  onBusy={onBusy}
                />
                <p className="text-[13px] text-muted">
                  Киноны нэрийн лого, тунгалаг дэвсгэртэй PNG эсвэл WebP. Апп-ын толгойд нэрийн
                  оронд гарна. Заавал оруулна.
                </p>
              </div>
            </div>
          </div>
        </section>

        {errors.map((e) => (
          <Notice key={e}>{e}</Notice>
        ))}
        {deleteBlocked && (
          <Notice
            tone="warning"
            action={
              <Button size="sm" onClick={archive} disabled={pending}>
                Архивлах
              </Button>
            }
          >
            Үзвэртэй киног устгах боломжгүй. Оронд нь архивлаж, жагсаалтаас нууж болно.
          </Notice>
        )}

        <SaveBar
          status={
            saved ? (
              <Badge role="status" tone="success">
                Хадгаллаа
              </Badge>
            ) : null
          }
        >
          {movie && (
            <RowMenu
              label="Бусад үйлдэл"
              className="size-10 px-0"
              disabled={pending}
              actions={[
                {
                  label: 'Устгах',
                  destructive: true,
                  onSelect: remove,
                  confirm: {
                    title: 'Киног устгах уу?',
                    description: `“${movie.title}” бүр мөсөн устна. Буцаах боломжгүй.`,
                    action: 'Тийм, устга',
                  },
                },
              ]}
            />
          )}
          <Button type="submit" variant="primary" disabled={pending || uploading}>
            {uploading
              ? 'Зураг байршуулж байна…'
              : pending
                ? 'Хадгалж байна…'
                : movie
                  ? 'Хадгалах'
                  : 'Кино нэмэх'}
          </Button>
        </SaveBar>
      </form>
      <MoviePreview f={f} />
    </div>
  );
}
