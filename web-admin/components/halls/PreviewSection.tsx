'use client';

import { useEffect, useState } from 'react';
import { IconCompress, IconExpand } from '@/components/icons';
import { HallPreview, type PreviewMode, type PreviewSeat } from './HallPreview3DLazy';

const MODES: { key: PreviewMode; label: string }[] = [
  { key: 'overview', label: 'Танхимаас' },
  { key: 'seat', label: 'Суудлаас' },
];

/** The live 3D view of the hall with its two camera modes. */
export function PreviewSection({
  seats,
  screenW,
  screenH,
  screenX,
  hallName,
  selectedKey,
  eyeSeat,
}: {
  seats: PreviewSeat[];
  screenW: number;
  screenH: number;
  screenX: number;
  hallName: string;
  selectedKey: string | null;
  eyeSeat: PreviewSeat | null;
}) {
  const [mode, setMode] = useState<PreviewMode>('overview');
  // Expanded, the section covers the window (a plain overlay: element fullscreen is missing on
  // iPhone). Esc shrinks it back; the page underneath does not scroll meanwhile.
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!big) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    window.addEventListener('keydown', esc);
    return () => {
      root.style.overflow = '';
      window.removeEventListener('keydown', esc);
    };
  }, [big]);
  const Toggle = big ? IconCompress : IconExpand;
  return (
    <section
      className={
        big
          ? 'fixed inset-0 z-50 flex flex-col bg-raised p-4 sm:p-6'
          : 'highlight rounded-panel border border-hairline bg-raised p-4'
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[15px] font-semibold text-ink">3D харагдац</h2>
        <fieldset
          aria-label="3D харагдацын горим"
          className="relative grid grid-cols-2 rounded-card bg-fill p-0.5"
        >
          {MODES.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
              className={`focus-ring rounded-[8px] px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                mode === key ? 'bg-thumb text-ink shadow-sm' : 'text-body hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={() => setBig((b) => !b)}
          aria-label={big ? 'Жижигрүүлэх' : 'Томруулах'}
          title={big ? 'Жижигрүүлэх (Esc)' : 'Томруулах'}
          className="focus-ring grid size-8 place-items-center rounded-card text-body transition-colors hover:bg-fill hover:text-ink"
        >
          <Toggle size={16} />
        </button>
      </div>
      <div
        className={`overflow-hidden rounded-card border border-hairline bg-canvas ${big ? 'min-h-0 flex-1' : 'aspect-video'}`}
      >
        <HallPreview
          seats={seats}
          screenW={screenW}
          screenH={screenH}
          screenX={screenX}
          hallName={hallName}
          selectedKey={selectedKey}
          eyeSeat={eyeSeat}
          mode={mode}
          freeWheel={big}
          ariaLabel="Танхимын 3D харагдац"
        />
      </div>
      <p className="mt-2 text-xs text-muted">
        {mode === 'overview'
          ? big
            ? 'Чирж эргүүлнэ · Shift эсвэл ⌘/Ctrl + чирж зөөнө · гүйлгэж ойртуулна.'
            : 'Чирж эргүүлнэ · Shift эсвэл ⌘/Ctrl + чирж зөөнө · ⌘/Ctrl + гүйлгэж ойртуулна.'
          : 'Суудал дээр дарж тэр суудлаас харна.'}
      </p>
    </section>
  );
}
