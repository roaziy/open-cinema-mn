'use client';

import { useRouter } from 'next/navigation';
import { type ChangeEvent, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';
import { Labeled, Select, TextInput } from '@/components/ui/Inputs';
import { Notice } from '@/components/ui/Notice';
import { call, messageOf } from '@/lib/client-api';
import {
  type AdminHallDetail,
  type HallTemplate,
  seatViewStats,
  templateKinds,
} from '@/lib/shared';
import { ImagePicker } from '../movies/ImagePicker';
import { GeneratorFields } from './GeneratorFields';
import { KIND_LABEL } from './kinds';
import { PaintToolbar } from './PaintToolbar';
import { PreviewSection } from './PreviewSection';
import { SeatPlan } from './SeatPlan';
import { SeatStats } from './SeatStats';
import { SideProfile } from './SideProfile';
import { saveHall } from './saveHall';
import { TemplatePicker } from './TemplatePicker';
import { useHallDraft } from './useHallDraft';

export function HallEditor({
  hall,
  branches,
  defaultBranchId,
}: {
  hall: AdminHallDetail | null;
  branches: { id: string; name: string }[];
  defaultBranchId?: string;
}) {
  const router = useRouter();
  const d = useHallDraft(hall);
  const [name, setName] = useState(hall?.name ?? '');
  const [branchId, setBranchId] = useState(
    hall?.branchId ?? defaultBranchId ?? branches[0]?.id ?? '',
  );
  const [screenW, setScreenW] = useState(String(hall?.screen_width_m ?? 10));
  const [screenH, setScreenH] = useState(String(hall?.screen_height_m ?? 4.5));
  const [image, setImage] = useState(hall?.imageUrl ?? '');
  // Bumped on "remove" so the picker drops the preview of a file it just showed.
  const [pickerKey, setPickerKey] = useState(0);
  const [uploads, setUploads] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, start] = useTransition();
  // The settings column sticks and scrolls on its own while the plan and views scroll. Fades on
  // its edges say there is more above or below (macOS hides idle scrollbars).
  const column = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  const edges = useCallback(() => {
    const el = column.current;
    if (!el) return;
    const up = el.scrollTop > 2;
    const down = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setMore((m) => (m.up === up && m.down === down ? m : { up, down }));
  }, []);
  useEffect(() => {
    const el = column.current;
    if (!el) return;
    edges();
    const watch = new ResizeObserver(edges);
    watch.observe(el);
    if (el.firstElementChild) watch.observe(el.firstElementChild);
    return () => watch.disconnect();
  }, [edges]);
  // Any edit after a save makes "Хадгаллаа" stale.
  const edited =
    <A extends unknown[]>(fn: (...a: A) => void) =>
    (...a: A) => {
      setSaved(false);
      fn(...a);
    };

  const locked = !!hall?.locked;
  const sw = Number(screenW) > 0 ? Number(screenW) : (hall?.screen_width_m ?? 10);
  const sh = Number(screenH) > 0 ? Number(screenH) : (hall?.screen_height_m ?? 4.5);
  const screenX = hall?.screen_x_m ?? 0;
  const sel = d.selectedSeat;
  const probe = sel ?? d.seats[Math.floor(d.seats.length / 2)] ?? null;
  const stats = sel
    ? seatViewStats(sel, { screen_width_m: sw, screen_height_m: sh, screen_x_m: screenX })
    : null;
  const metaChanged =
    !!hall &&
    (name.trim() !== hall.name ||
      Number(screenW) !== hall.screen_width_m ||
      Number(screenH) !== hall.screen_height_m ||
      (image || null) !== hall.imageUrl);
  const dirty = d.pending.size > 0 || d.regenerate || metaChanged;

  function save() {
    const problems: string[] = [];
    if (!name.trim()) problems.push('Танхимын нэрээ оруулна уу.');
    if (!branchId) problems.push('Салбараа сонгоно уу.');
    if (!d.genValid) problems.push('Суудлын тохиргооны утгуудыг шалгана уу.');
    if (!(Number(screenW) > 0 && Number(screenH) > 0))
      problems.push('Дэлгэцийн хэмжээг шалгана уу.');
    setErrors(problems);
    if (problems.length) return;
    start(async () => {
      try {
        const detail = await saveHall({
          hall,
          branchId,
          name: name.trim(),
          screenW: Number(screenW),
          screenH: Number(screenH),
          imageUrl: image || null,
          gen: d.gen,
          regenerate: d.regenerate,
          pending: d.pending,
        });
        d.clearPending();
        setSaved(true);
        // An API from before hall photos accepts the save but drops the photo: say so instead of
        // letting it vanish on the next load.
        if ((detail.imageUrl ?? null) !== (image || null)) {
          setErrors([
            'Зураг хадгалагдсангүй: сервер хуучин хувилбартай байна. Шинэчилсний дараа дахин хадгална уу.',
          ]);
        }
        if (!hall) {
          toast.success('Танхим үүслээ');
          router.replace(`/admin/halls/${detail.id}`);
        } else router.refresh();
      } catch (err) {
        setErrors([messageOf(err)]);
        router.refresh();
      }
    });
  }

  function setRetired(retired: boolean) {
    if (!hall) return;
    setErrors([]);
    start(async () => {
      try {
        const next = await call<AdminHallDetail>('PATCH', `/admin/halls/${hall.id}`, { retired });
        // An API from before retiring accepts the request and ignores it: say so.
        if ((next.retired ?? false) !== retired) {
          setErrors([
            'Өөрчлөгдсөнгүй: сервер хуучин хувилбартай байна. Шинэчилсний дараа дахин оролдоно уу.',
          ]);
          return;
        }
        toast.success(retired ? 'Танхим ашиглалтаас гарлаа' : 'Танхим сэргээгдлээ');
        router.refresh();
      } catch (err) {
        setErrors([messageOf(err)]);
      }
    });
  }

  return (
    <div className="space-y-4">
      {hall?.retired && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-hue-yellow/30 bg-hue-yellow/10 px-3 py-2 text-[13px] text-body">
          <p>Энэ танхим ашиглалтаас гарсан: танхимын жагсаалт, хуваарьт харагдахгүй.</p>
          <Button variant="secondary" size="sm" onClick={() => setRetired(false)} disabled={busy}>
            Сэргээх
          </Button>
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div
          ref={column}
          onScroll={edges}
          className="xl:sticky xl:top-4 xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-ink/15 hover:[&::-webkit-scrollbar-thumb]:bg-ink/30 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1.5"
        >
          {more.up && (
            <div
              aria-hidden
              className="pointer-events-none sticky top-0 z-10 -mb-10 hidden h-10 bg-gradient-to-b from-canvas to-transparent xl:block"
            />
          )}
          <div className="space-y-4">
            {!hall && (
              <TemplatePicker
                onPick={edited((t: HallTemplate) => {
                  if (!name.trim()) setName(t.name);
                  setScreenW(String(t.screenW));
                  setScreenH(String(t.screenH));
                  d.applyLayout(t.gen, templateKinds(t));
                })}
              />
            )}
            <section className="highlight space-y-4 rounded-panel border border-hairline bg-raised p-4">
              <div>
                {/* Landscape, cropped as the hall card on the list crops it. */}
                <ImagePicker
                  key={pickerKey}
                  label="Танхимын зураг"
                  url={image || null}
                  aspect="aspect-[16/10]"
                  onUploaded={edited((url: string) => setImage(url))}
                  onError={(m) => setErrors([m])}
                  onBusy={(on) => setUploads((n) => n + (on ? 1 : -1))}
                />
                <div className="mt-1.5 flex items-start justify-between gap-3">
                  <p className="text-xs text-muted">
                    Танхимын дотор талын бодит зураг, хэвтээ (16:10 орчим). Байхгүй бол танхимын
                    өнгөөр орлоно.
                  </p>
                  {image && (
                    <button
                      type="button"
                      onClick={edited(() => {
                        setImage('');
                        setPickerKey((k) => k + 1);
                      })}
                      className="focus-ring shrink-0 rounded text-xs font-medium text-muted hover:text-ink"
                    >
                      Зургийг хасах
                    </button>
                  )}
                </div>
              </div>
              <Labeled label="Танхимын нэр" htmlFor="h-name">
                <TextInput
                  id="h-name"
                  value={name}
                  maxLength={120}
                  onChange={edited((e: ChangeEvent<HTMLInputElement>) => setName(e.target.value))}
                />
              </Labeled>
              {!hall && (
                <Labeled label="Салбар" htmlFor="h-branch">
                  <Select
                    id="h-branch"
                    value={branchId}
                    onValueChange={edited(setBranchId)}
                    options={branches.map((b) => ({ value: b.id, label: b.name }))}
                  />
                </Labeled>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Labeled label="Дэлгэцийн өргөн (м)" htmlFor="h-sw">
                  <TextInput
                    id="h-sw"
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min={1}
                    value={screenW}
                    onChange={edited((e: ChangeEvent<HTMLInputElement>) =>
                      setScreenW(e.target.value),
                    )}
                  />
                </Labeled>
                <Labeled label="Дэлгэцийн өндөр (м)" htmlFor="h-sh">
                  <TextInput
                    id="h-sh"
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min={1}
                    value={screenH}
                    onChange={edited((e: ChangeEvent<HTMLInputElement>) =>
                      setScreenH(e.target.value),
                    )}
                  />
                </Labeled>
              </div>
            </section>

            <section className="highlight space-y-4 rounded-panel border border-hairline bg-raised p-4">
              <h2 className="text-[15px] font-semibold text-ink">Суудлын зохион байгуулалт</h2>
              {locked && (
                <p className="rounded-card border border-hue-yellow/30 bg-hue-yellow/10 px-3 py-2 text-[13px] text-body">
                  Энэ танхимын суудлаар тасалбар олгогдсон тул эгнээ, суудлын тоог өөрчлөх
                  боломжгүй. Байрлал, муруйлт, будалтыг өөрчилж болно.
                </p>
              )}
              <GeneratorFields raw={d.raw} setRaw={edited(d.setRaw)} locked={locked} />
              {!d.genValid && (
                <Notice>
                  Суудлын тохиргооны утгуудыг шалгана уу. Сүүлийн зөв утгаар харуулж байна.
                </Notice>
              )}
            </section>
          </div>
          {more.down && (
            <div
              aria-hidden
              className="pointer-events-none sticky bottom-0 -mt-10 hidden h-10 bg-gradient-to-t from-canvas to-transparent xl:block"
            />
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <section className="highlight rounded-panel border border-hairline bg-raised p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <PaintToolbar tool={d.tool} setTool={d.setTool} counts={d.counts} />
              <p className="ml-auto text-[13px] text-muted tabular-nums">
                Нийт {d.seats.length} суудал
              </p>
            </div>
            {d.regenerate && (
              <p className="mb-3 rounded-card border border-hue-yellow/30 bg-hue-yellow/10 px-3 py-2 text-[13px] text-body">
                {d.keepsPaint
                  ? 'Шинэ байрлалын урьдчилсан харагдац. Хадгалахад суудлууд шинэ байрлалд шилжиж, будалт хэвээр үлдэнэ.'
                  : 'Шинэ зохион байгуулалтын урьдчилсан харагдац. Хадгалахад бүх суудал дахин үүсч, өмнөх будалт арилна.'}
              </p>
            )}
            <div className="overflow-hidden rounded-card border border-hairline bg-canvas p-3">
              <SeatPlan
                seats={d.seats}
                pitchM={d.gen.seatPitchM}
                screenWidthM={sw}
                screenXM={screenX}
                selected={d.selected}
                onPaint={edited(d.paint)}
                onPaintRow={edited(d.paintRow)}
                onPaintMany={edited(d.paintMany)}
                boxSelect={d.tool !== 'view'}
                ariaLabel="Танхимын суудлын зураг"
              />
            </div>
            <p className="mt-2 text-xs text-muted">
              {d.tool === 'view'
                ? 'Суудал дээр дарж хажуугийн зүсэлт, харагдацыг үзнэ.'
                : `“${KIND_LABEL[d.tool]}” сонгосон: суудал дээр дарж эсвэл чирж будна, хоосон газраас чирж хүрээлбэл бүгдийг нэг дор, эгнээний үсэг дээр дарвал эгнээг бүхэлд нь будна.`}
            </p>
          </section>

          <PreviewSection
            seats={d.seats}
            screenW={sw}
            screenH={sh}
            screenX={screenX}
            hallName={name}
            selectedKey={d.selected}
            eyeSeat={probe}
          />

          <section className="highlight grid gap-4 rounded-panel border border-hairline bg-raised p-4 lg:grid-cols-[minmax(0,1fr)_200px]">
            <div>
              <h2 className="mb-2 text-[15px] font-semibold text-ink">Хажуугийн зүсэлт</h2>
              <div className="rounded-card border border-hairline bg-canvas p-2">
                <SideProfile seats={d.seats} seat={probe} screenHeightM={sh} />
              </div>
            </div>
            <SeatStats seat={sel ? `${sel.rowLabel}${sel.number}` : null} stats={stats} />
          </section>

          {errors.map((e) => (
            <Notice key={e}>{e}</Notice>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              onClick={save}
              disabled={busy || uploads > 0 || (!!hall && !dirty)}
            >
              {uploads > 0
                ? 'Зураг байршуулж байна…'
                : busy
                  ? 'Хадгалж байна…'
                  : !hall
                    ? 'Танхим үүсгэх'
                    : d.regenerate
                      ? 'Суудлыг дахин үүсгэх'
                      : 'Хадгалах'}
            </Button>
            {d.pending.size > 0 && (
              <>
                <span className="text-[13px] text-muted tabular-nums">
                  {d.pending.size} суудал будагдсан
                </span>
                <Button variant="ghost" size="sm" onClick={edited(d.clearPending)}>
                  Будалтыг болиулах
                </Button>
              </>
            )}
            {saved && (
              <span role="status" className="text-[13px] text-success">
                Хадгаллаа
              </span>
            )}
            {hall && !hall.retired && (
              <Confirm
                title="Танхимыг ашиглалтаас гаргах уу?"
                description="Танхимын жагсаалт, хуваарьт харагдахгүй болно. Өмнөх үзвэр, тасалбар, борлуулалт хадгалагдана. Хүссэн үедээ сэргээж болно."
                action="Тийм, гаргах"
                onConfirm={() => setRetired(true)}
              >
                <Button variant="ghost" disabled={busy}>
                  Ашиглалтаас гаргах
                </Button>
              </Confirm>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
