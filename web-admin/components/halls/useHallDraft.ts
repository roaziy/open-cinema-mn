'use client';

import { useMemo, useState } from 'react';
import { DEFAULT_GEN, inferGen, parseAisles, sameGen } from '@/lib/hall-layout';
import { type AdminHallDetail, generateSeats, HallGenParams, type SeatKind } from '@/lib/shared';
import type { PlanSeat } from './SeatPlan';

export type Raw = {
  rows: string;
  seatsPerRow: string;
  seatPitchM: string;
  rowSpacingM: string;
  aisleAfter: string;
  firstRowDistanceM: string;
  risePerRowM: string;
  curveM: string;
};

export type Tool = 'view' | SeatKind;

const toRaw = (g: HallGenParams): Raw => ({
  rows: String(g.rows),
  seatsPerRow: String(g.seatsPerRow),
  seatPitchM: String(g.seatPitchM),
  rowSpacingM: String(g.rowSpacingM),
  aisleAfter: g.aisleAfter.join(', '),
  firstRowDistanceM: String(g.firstRowDistanceM),
  risePerRowM: String(g.risePerRowM),
  curveM: String(g.curveM),
});

/** Parses what is typed; aisles are normalised for the row length so equal layouts compare equal. */
function parseRaw(raw: Raw) {
  const seatsPerRow = Number(raw.seatsPerRow);
  return HallGenParams.safeParse({
    rows: Number(raw.rows),
    seatsPerRow,
    seatPitchM: Number(raw.seatPitchM),
    rowSpacingM: Number(raw.rowSpacingM),
    aisleAfter: parseAisles(raw.aisleAfter, seatsPerRow),
    firstRowDistanceM: Number(raw.firstRowDistanceM),
    risePerRowM: Number(raw.risePerRowM),
    curveM: Number(raw.curveM),
  });
}

export const seatKey = (row: string, n: number) => `${row}-${n}`;

/**
 * Everything the hall editor edits, in one place: the typed generator values (and the last valid
 * parse of them), unsaved seat painting, and the seats the plan shows. The plan regenerates only
 * when the generator values change, not on every paint move.
 */
export function useHallDraft(hall: AdminHallDetail | null) {
  const baseline = useMemo(() => (hall ? inferGen(hall.seats) : null), [hall]);
  const [raw, setRawState] = useState<Raw>(toRaw(baseline ?? DEFAULT_GEN));
  const [gen, setGen] = useState<HallGenParams>(baseline ?? DEFAULT_GEN);
  const [genValid, setGenValid] = useState(true);
  const [pending, setPending] = useState<Map<string, SeatKind>>(new Map());
  const [tool, setTool] = useState<Tool>('view');
  const [selected, setSelected] = useState<string | null>(null);

  const regenerate = !!hall && !!baseline && !sameGen(gen, baseline);
  const fromScratch = !hall || regenerate;

  // A new layout with the stored seats' identities only moves them: the API keeps their kinds.
  const keepsPaint = useMemo(() => {
    if (!hall || !regenerate) return false;
    const stored = new Set(hall.seats.map((s) => seatKey(s.rowLabel, s.number)));
    const next = generateSeats(gen);
    return (
      next.length === stored.size && next.every((s) => stored.has(seatKey(s.rowLabel, s.number)))
    );
  }, [hall, regenerate, gen]);

  const base = useMemo(() => {
    if (!fromScratch)
      return (hall?.seats ?? []).map((s) => ({ ...s, key: seatKey(s.rowLabel, s.number) }));
    const kinds = new Map(
      keepsPaint ? (hall?.seats ?? []).map((s) => [seatKey(s.rowLabel, s.number), s.kind]) : [],
    );
    return generateSeats(gen).map((s) => {
      const key = seatKey(s.rowLabel, s.number);
      return { ...s, key, kind: kinds.get(key) ?? s.kind };
    });
  }, [fromScratch, keepsPaint, gen, hall]);

  const seats: PlanSeat[] = useMemo(
    () =>
      base.map((s) => {
        const kind = pending.get(s.key) ?? s.kind;
        return { ...s, kind, changed: kind !== s.kind };
      }),
    [base, pending],
  );
  const byKey = useMemo(() => new Map(seats.map((s) => [s.key, s])), [seats]);
  const counts = useMemo(() => {
    const c: Record<SeatKind, number> = { standard: 0, premium: 0, wheelchair: 0, blocked: 0 };
    for (const s of seats) c[s.kind]++;
    return c;
  }, [seats]);

  function setRaw(key: keyof Raw, value: string) {
    const next = { ...raw, [key]: value };
    setRawState(next);
    const parsed = parseRaw(next);
    setGenValid(parsed.success);
    if (parsed.success) setGen(parsed.data);
  }

  const setKinds = (keys: string[]) =>
    setPending((old) => {
      const next = new Map(old);
      const stored = new Map(base.map((s) => [s.key, s.kind]));
      for (const k of keys) {
        if (tool === 'view') break;
        if (tool === stored.get(k)) next.delete(k);
        else next.set(k, tool);
      }
      return next;
    });

  return {
    raw,
    setRaw,
    /** Replaces the layout and paint with a ready-made one (new halls only). */
    applyLayout(next: HallGenParams, kinds: Map<string, SeatKind>) {
      setRawState(toRaw(next));
      setGen(next);
      setGenValid(true);
      setPending(new Map(kinds));
      setSelected(null);
    },
    gen,
    genValid,
    regenerate,
    keepsPaint,
    fromScratch,
    seats,
    counts,
    pending,
    clearPending: () => setPending(new Map()),
    tool,
    setTool,
    selected,
    selectedSeat: selected ? (byKey.get(selected) ?? null) : null,
    paint(key: string) {
      if (!byKey.has(key)) return;
      setSelected(key);
      setKinds([key]);
    },
    paintRow(rowLabel: string) {
      setKinds(seats.filter((s) => s.rowLabel === rowLabel).map((s) => s.key));
    },
    paintMany(keys: string[]) {
      setKinds(keys.filter((k) => byKey.has(k)));
    },
  };
}

export type HallDraft = ReturnType<typeof useHallDraft>;
