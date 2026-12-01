'use client';

import { useState } from 'react';
import { HallPreview, type PreviewMode, type PreviewSeat } from './HallPreview3DLazy';

const MODES: { key: PreviewMode; label: string }[] = [
  { key: 'overview', label: 'Заалаас' },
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
  return (
    <section className="highlight rounded-panel border border-hairline bg-raised p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">3D харагдац</h2>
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
      </div>
      <div className="aspect-video overflow-hidden rounded-card border border-hairline bg-canvas">
        <HallPreview
          seats={seats}
          screenW={screenW}
          screenH={screenH}
          screenX={screenX}
          hallName={hallName}
          selectedKey={selectedKey}
          eyeSeat={eyeSeat}
          mode={mode}
          ariaLabel="Заалны 3D харагдац"
        />
      </div>
      <p className="mt-2 text-xs text-muted">
        {mode === 'overview'
          ? 'Чирж эргүүлнэ, гүйлгэж ойртуулна.'
          : 'Суудал дээр дарж тэр суудлаас харна.'}
      </p>
    </section>
  );
}
