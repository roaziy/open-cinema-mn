'use client';

import { DatePicker, Labeled, Select, TextArea, TextInput } from '@/components/ui/Inputs';
import type { AdminGenre } from '@/lib/shared';
import { GenrePicker } from './GenrePicker';
import type { Form } from './movieForm';
import { RatingPicker } from './RatingPicker';

/** The header blurb's limit (the API's too): about three lines on a phone. */
const SHORT_MAX = 160;

const STATUSES: { value: Form['status']; label: string }[] = [
  { value: 'now', label: 'Үзүүлж байгаа' },
  { value: 'soon', label: 'Удахгүй' },
  { value: 'archived', label: 'Архив' },
];

/** The text fields of the movie form. */
export function MovieFields({
  f,
  set,
  genres,
}: {
  f: Form;
  genres: AdminGenre[];
  set: <K extends keyof Form>(k: K, v: Form[K]) => void;
}) {
  return (
    <section className="highlight grid gap-4 rounded-panel border border-hairline bg-raised p-5 sm:grid-cols-2">
      <Labeled label="Нэр" htmlFor="m-title" className="sm:col-span-2">
        <TextInput
          id="m-title"
          value={f.title}
          maxLength={200}
          onChange={(e) => set('title', e.target.value)}
        />
      </Labeled>
      <Labeled
        label="Богино тайлбар"
        htmlFor="m-short"
        className="sm:col-span-2"
        hint="Апп-ын толгой хэсэгт лого, огнооны доор 3 мөрөөр харагдана. Хоосон бол доорх тайлбарын эхлэл гарна."
        counter={`${f.shortSynopsis.length}/${SHORT_MAX}`}
      >
        <TextArea
          id="m-short"
          rows={2}
          maxLength={SHORT_MAX}
          className="min-h-0"
          value={f.shortSynopsis}
          onChange={(e) => set('shortSynopsis', e.target.value)}
        />
      </Labeled>
      <Labeled label="Тайлбар" htmlFor="m-syn" className="sm:col-span-2">
        <TextArea
          id="m-syn"
          rows={4}
          value={f.synopsis}
          onChange={(e) => set('synopsis', e.target.value)}
        />
      </Labeled>
      <Labeled label="Үргэлжлэх хугацаа (мин)" htmlFor="m-dur">
        <TextInput
          id="m-dur"
          type="number"
          inputMode="numeric"
          min={1}
          max={600}
          value={f.durationMin}
          onChange={(e) => set('durationMin', e.target.value)}
        />
      </Labeled>
      <RatingPicker value={f.ageRating} onChange={(r) => set('ageRating', r)} />
      <Labeled label="Гарах огноо" htmlFor="m-date">
        <DatePicker id="m-date" value={f.releaseDate} onChange={(v) => set('releaseDate', v)} />
      </Labeled>
      <Labeled label="Төлөв" htmlFor="m-status">
        <Select
          id="m-status"
          value={f.status}
          onValueChange={(v) => set('status', v)}
          options={STATUSES}
        />
      </Labeled>
      <Labeled
        label="Төрөл"
        htmlFor="m-genre"
        className="sm:col-span-2"
        hint="Эхний төрөл үндсэн: апп-ын картан дээр зөвхөн үүнийг харуулна. Хамгийн ихдээ 5."
      >
        <GenrePicker
          id="m-genre"
          genres={genres}
          value={f.genreIds}
          onChange={(ids) => set('genreIds', ids)}
        />
      </Labeled>
      <Labeled label="Трейлер холбоос" htmlFor="m-trailer" className="sm:col-span-2">
        <TextInput
          id="m-trailer"
          type="url"
          placeholder="https://"
          value={f.trailerUrl}
          onChange={(e) => set('trailerUrl', e.target.value)}
        />
      </Labeled>
    </section>
  );
}
