'use client';

import { Labeled, TextInput } from '@/components/ui/Inputs';
import type { Raw } from './useHallDraft';

const NUMBERS: {
  key: keyof Raw;
  label: string;
  step: string;
  /** Still editable on a hall that sold tickets: moving seats keeps their ids. */
  geometry: boolean;
  hint?: string;
}[] = [
  { key: 'rows', label: 'Эгнээ', step: '1', geometry: false },
  { key: 'seatsPerRow', label: 'Эгнээн дэх суудал', step: '1', geometry: false },
  { key: 'seatPitchM', label: 'Суудлын зай (м)', step: '0.05', geometry: true },
  { key: 'rowSpacingM', label: 'Эгнээний зай (м)', step: '0.05', geometry: true },
  { key: 'firstRowDistanceM', label: '1-р эгнээ хүртэл (м)', step: '0.1', geometry: true },
  { key: 'risePerRowM', label: 'Өндөр/эгнээ (м)', step: '0.05', geometry: true },
  {
    key: 'curveM',
    label: 'Эгнээний муруйлт (м)',
    step: '0.05',
    geometry: true,
    hint: '0 бол шулуун. А эгнээний хоёр зах дэлгэц рүү хэдэн метр ойртохыг заана.',
  },
];

/** The generator's numbers and aisle list. A `locked` hall keeps its row and seat counts. */
export function GeneratorFields({
  raw,
  setRaw,
  locked,
}: {
  raw: Raw;
  setRaw: (key: keyof Raw, value: string) => void;
  locked: boolean;
}) {
  // The curve's limit depends on another field, so say it at the field instead of only in the
  // section's general notice (often below the fold).
  const curveMax = Number(raw.rowSpacingM) / 2;
  const curveBad = Number.isFinite(curveMax) && Number(raw.curveM) > curveMax + 1e-9;
  return (
    <>
      <div className="grid grid-cols-2 items-end gap-3">
        {NUMBERS.map((n) => {
          const bad = n.key === 'curveM' && curveBad;
          return (
            <Labeled
              key={n.key}
              label={n.label}
              htmlFor={`g-${n.key}`}
              hint={n.hint}
              error={
                bad
                  ? `Хамгийн ихдээ ${Number(curveMax.toFixed(2))} м: эгнээний зайн хагас.`
                  : undefined
              }
              className={n.key === 'curveM' ? 'col-span-2' : ''}
            >
              <TextInput
                id={`g-${n.key}`}
                type="number"
                inputMode="decimal"
                step={n.step}
                min={0}
                max={n.key === 'curveM' && curveMax > 0 ? curveMax : undefined}
                aria-invalid={bad || undefined}
                value={raw[n.key]}
                disabled={locked && !n.geometry}
                onChange={(e) => setRaw(n.key, e.target.value)}
              />
            </Labeled>
          );
        })}
      </div>
      <Labeled
        label="Явган замын байрлал"
        htmlFor="g-aisle"
        hint="Аль суудлын дараа зай гарахыг таслалаар. Жишээ нь 7, 14"
      >
        <TextInput
          id="g-aisle"
          value={raw.aisleAfter}
          onChange={(e) => setRaw('aisleAfter', e.target.value)}
        />
      </Labeled>
    </>
  );
}
