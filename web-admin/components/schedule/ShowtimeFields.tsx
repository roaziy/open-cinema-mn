'use client';

import { useState } from 'react';
import { DatePicker, Labeled, Select, TextInput, TimePicker } from '@/components/ui/Inputs';
import { ubInstant } from '@/lib/format';
import { type AdminMovie, type AdminShowtime, formatUbTime, ubDate } from '@/lib/shared';
import type { DrawerTarget, HallOption } from './ShowtimeDrawer';

export const FORMATS = ['2D', '3D', 'IMAX'] as const;

/** Form state of the showing drawer. Start values come from the showing being edited or the click. */
export function useShowtimeDraft(
  target: DrawerTarget | null,
  movies: AdminMovie[],
  halls: HallOption[],
) {
  const editing = target?.mode === 'edit' ? target.showtime : null;
  const create = target?.mode === 'create' ? target : null;
  const [movieId, setMovieId] = useState(
    editing?.movieId ?? movies.find((m) => m.status === 'now')?.id ?? movies[0]?.id ?? '',
  );
  const [hallId, setHallId] = useState(editing?.hallId ?? create?.hallId ?? halls[0]?.id ?? '');
  const [date, setDate] = useState(editing ? ubDate(editing.startsAt) : (create?.date ?? ''));
  const [time, setTime] = useState(
    editing ? formatUbTime(editing.startsAt) : (create?.time ?? '18:00'),
  );
  const [format, setFormat] = useState<(typeof FORMATS)[number]>(editing?.format ?? '2D');
  const [std, setStd] = useState(String(editing?.priceStandard ?? 15000));
  const [prem, setPrem] = useState(String(editing?.pricePremium ?? 22000));
  return {
    values: {
      movieId,
      hallId,
      startsAt: date && time ? ubInstant(date, time) : '',
      format,
      priceStandard: Number(std),
      pricePremium: Number(prem),
    },
    fields: {
      movieId,
      setMovieId,
      hallId,
      setHallId,
      date,
      setDate,
      time,
      setTime,
      format,
      setFormat,
      std,
      setStd,
      prem,
      setPrem,
    },
  };
}

type Fields = ReturnType<typeof useShowtimeDraft>['fields'];

export function ShowtimeFields({
  f,
  movies,
  halls,
  editing,
  structureLocked,
  pricesLocked,
}: {
  f: Fields;
  movies: AdminMovie[];
  halls: HallOption[];
  editing: AdminShowtime | null;
  /** Tickets are sold (or the showing is over): only prices may change. */
  structureLocked: boolean;
  /** Cancelled or started: nothing may change. */
  pricesLocked: boolean;
}) {
  const movie = movies.find((m) => m.id === f.movieId);
  return (
    <div className="space-y-4">
      <fieldset disabled={structureLocked} className="space-y-4 disabled:opacity-60">
        <Labeled
          label="Кино"
          htmlFor="t-movie"
          hint={movie ? `Үргэлжлэх хугацаа ${movie.durationMin} мин` : undefined}
        >
          <Select
            id="t-movie"
            focusFirst
            disabled={structureLocked}
            value={f.movieId}
            onValueChange={f.setMovieId}
            options={movies
              .filter((m) => m.status !== 'archived' || m.id === f.movieId)
              .map((m) => ({ value: m.id, label: m.title }))}
          />
        </Labeled>
        <Labeled label="Танхим" htmlFor="t-hall">
          <Select
            id="t-hall"
            disabled={structureLocked}
            value={f.hallId}
            onValueChange={f.setHallId}
            options={halls.map((h) => ({ value: h.id, label: `${h.branchName} · ${h.name}` }))}
          />
        </Labeled>
        <div className="grid grid-cols-2 gap-3">
          <Labeled label="Огноо" htmlFor="t-date">
            <DatePicker
              id="t-date"
              disabled={structureLocked}
              value={f.date}
              onChange={f.setDate}
            />
          </Labeled>
          <Labeled label="Эхлэх цаг" htmlFor="t-time">
            <TimePicker
              id="t-time"
              disabled={structureLocked}
              value={f.time}
              onChange={f.setTime}
            />
          </Labeled>
        </div>
        <Labeled label="Формат" htmlFor="t-format">
          <Select
            id="t-format"
            disabled={structureLocked}
            value={f.format}
            onValueChange={f.setFormat}
            options={FORMATS.map((x) => ({ value: x, label: x }))}
          />
        </Labeled>
      </fieldset>
      <fieldset disabled={pricesLocked} className="grid grid-cols-2 gap-3 disabled:opacity-60">
        <Labeled label="Энгийн суудлын үнэ (₮)" htmlFor="t-std">
          <TextInput
            id="t-std"
            type="number"
            inputMode="numeric"
            step={500}
            min={0}
            value={f.std}
            onChange={(e) => f.setStd(e.target.value)}
          />
        </Labeled>
        <Labeled label="Премиум суудлын үнэ (₮)" htmlFor="t-prem">
          <TextInput
            id="t-prem"
            type="number"
            inputMode="numeric"
            step={500}
            min={0}
            value={f.prem}
            onChange={(e) => f.setPrem(e.target.value)}
          />
        </Labeled>
      </fieldset>
      {editing && editing.sold > 0 && !pricesLocked && (
        <p className="text-xs text-muted">
          Тасалбар зарагдсан үзвэрийн кино, танхим, цаг, форматыг өөрчлөх боломжгүй. Үнийг л өөрчилж
          болно, өмнө төлсөн захиалгад нөлөөлөхгүй.
        </p>
      )}
    </div>
  );
}
