'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { IconChevronDown, IconChevronUp, IconClose } from '@/components/icons';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Inputs';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { Poster } from '@/components/ui/Poster';
import { call, messageOf } from '@/lib/client-api';
import type { AdminTrending } from '@/lib/shared';

type Mode = AdminTrending['mode'];
type Pick = { id: string; title: string; posterUrl: string; tone: string };

const SLOTS = 3;
const MODES: { key: Mode; label: string }[] = [
  { key: 'auto', label: 'Автомат' },
  { key: 'manual', label: 'Гараар' },
];

/** Three slots, each a film id or '' when empty. */
const toSlots = (ids: string[]): string[] => Array.from({ length: SLOTS }, (_, i) => ids[i] ?? '');
/** What is saved: the filled slots in order, empty ones dropped. */
const toIds = (slots: string[]): string[] => slots.filter(Boolean);

export function TrendingView({ trending, movies }: { trending: AdminTrending; movies: Pick[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(trending.mode);
  const [slots, setSlots] = useState(() => toSlots(trending.movieIds));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const byId = new Map(movies.map((m) => [m.id, m]));
  // Switching to Автомат keeps the picks, so a stored list is not lost by a stray click; they
  // only count in Гараар.
  const savedIds = trending.movieIds.join();
  const changed = mode !== trending.mode || (mode === 'manual' && toIds(slots).join() !== savedIds);

  function setSlot(i: number, id: string) {
    setSlots((s) => s.map((v, j) => (j === i ? id : v)));
  }
  function move(i: number, by: -1 | 1) {
    setSlots((s) => {
      const next = [...s];
      const a = next[i] as string;
      next[i] = next[i + by] as string;
      next[i + by] = a;
      return next;
    });
  }

  function save() {
    setError(null);
    start(async () => {
      try {
        await call('PUT', '/admin/settings/trending', {
          mode,
          movieIds: mode === 'manual' ? toIds(slots) : trending.movieIds,
        });
        toast.success('Тренд хадгалагдлаа');
        router.refresh();
      } catch (err) {
        setError(messageOf(err));
      }
    });
  }

  return (
    <>
      <PageHeader title="Тренд" subtitle="Апп-ын нүүрний «Эрэлттэй» хэсэгт гарах 3 кино." />
      <div className="max-w-2xl space-y-4">
        {error && <Notice>{error}</Notice>}
        <div className="highlight overflow-hidden rounded-panel border border-hairline bg-raised">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <h2 className="text-[15px] font-semibold text-ink">Эрэлттэй хэсэг</h2>
            <fieldset className="inline-flex shrink-0 rounded-card border-0 bg-fill p-0.5">
              <legend className="sr-only">Горим</legend>
              {MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={mode === m.key}
                  onClick={() => setMode(m.key)}
                  className={`focus-ring rounded-tile px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    mode === m.key ? 'bg-thumb text-ink shadow-sm' : 'text-body hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </fieldset>
          </div>
          <div className="border-t border-hairline px-5 py-4">
            {mode === 'auto' ? (
              <p className="text-sm text-muted">
                Сүүлийн 7 хоногт хамгийн их тасалбар зарагдсан кинонууд, дараа нь нээлт нь хамгийн
                ойрхон кинонууд.
              </p>
            ) : (
              <div>
                <ol className="space-y-2">
                  {slots.map((id, i) => {
                    const picked = byId.get(id);
                    const taken = new Set(slots.filter((v, j) => v && j !== i));
                    return (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a slot is its position
                      <li key={i} className="flex items-center gap-3">
                        <span className="w-4 text-center text-sm font-medium text-muted tabular-nums">
                          {i + 1}
                        </span>
                        <Poster
                          src={picked?.posterUrl}
                          title={picked?.title ?? ''}
                          tone={picked?.tone}
                          className="h-14 w-10"
                        />
                        <Select
                          className="min-w-0 flex-1"
                          value={id}
                          onValueChange={(v) => setSlot(i, v)}
                          placeholder="Кино сонгох"
                          options={movies
                            .filter((m) => !taken.has(m.id))
                            .map((m) => ({ value: m.id, label: m.title }))}
                        />
                        <div className="flex gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`${i + 1}-р байрыг дээш`}
                            disabled={i === 0}
                            onClick={() => move(i, -1)}
                          >
                            <IconChevronUp size={16} aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`${i + 1}-р байрыг доош`}
                            disabled={i === SLOTS - 1}
                            onClick={() => move(i, 1)}
                          >
                            <IconChevronDown size={16} aria-hidden />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`${i + 1}-р байрыг цэвэрлэх`}
                            disabled={!id}
                            onClick={() => setSlot(i, '')}
                          >
                            <IconClose size={16} aria-hidden />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-3 text-sm text-muted">Сонгоогүй үлдсэн байрыг автоматаар нөхнө.</p>
              </div>
            )}
          </div>
          <section aria-label="Одоо апп-д харагдах" className="border-t border-hairline px-5 py-4">
            <h2 className="mb-3 text-sm font-medium text-ink">Одоо апп-д харагдах</h2>
            <div className="flex gap-3">
              {trending.preview.map((p) => (
                <div key={p.id} className="w-28">
                  <Poster src={p.posterUrl} title={p.title} className="aspect-[2/3] w-full" />
                  <p className="mt-1.5 line-clamp-2 text-xs text-body">{p.title}</p>
                </div>
              ))}
            </div>
          </section>
          <div className="flex items-center justify-end gap-3 border-t border-hairline px-5 py-3">
            {changed && <Badge tone="neutral">Хадгалаагүй өөрчлөлт</Badge>}
            <Button variant="primary" disabled={!changed || pending} onClick={save}>
              Хадгалах
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
