import { todayUb } from '@/lib/format';
import { type AdminMovie, AdminMovieBody, type AgeRating } from '@/lib/shared';

export type Form = {
  title: string;
  synopsis: string;
  shortSynopsis: string;
  durationMin: string;
  ageRating: AgeRating | '';
  /** Picked genre ids in order; the first is the main genre. */
  genreIds: string[];
  posterUrl: string;
  logoUrl: string;
  backdropUrl: string;
  trailerUrl: string;
  tone: string;
  releaseDate: string;
  status: AdminMovie['status'];
};

const FIELD_LABEL: Record<string, string> = {
  title: 'Нэр',
  synopsis: 'Тайлбар',
  shortSynopsis: 'Богино тайлбар',
  durationMin: 'Үргэлжлэх хугацаа',
  ageRating: 'Насны ангилал',
  genreIds: 'Төрөл',
  posterUrl: 'Постер',
  logoUrl: 'Лого',
  backdropUrl: 'Баннер',
  trailerUrl: 'Трейлер холбоос',
  tone: 'Өнгө',
  releaseDate: 'Гарах огноо',
};

export function initialForm(m: AdminMovie | null): Form {
  return {
    title: m?.title ?? '',
    synopsis: m?.synopsis ?? '',
    shortSynopsis: m?.shortSynopsis ?? '',
    durationMin: m ? String(m.durationMin) : '',
    ageRating: m?.ageRating ?? '',
    genreIds: m?.genreIds ?? [],
    posterUrl: m?.posterUrl ?? '',
    logoUrl: m?.logoUrl ?? '',
    backdropUrl: m?.backdropUrl ?? '',
    trailerUrl: m?.trailerUrl ?? '',
    tone: m?.tone ?? '#2E6BF0',
    releaseDate: m?.releaseDate ?? todayUb(),
    status: m?.status ?? 'soon',
  };
}

/** The API body for a form, or the Mongolian names of the fields that are wrong. */
export function toBody(
  f: Form,
): { ok: true; body: AdminMovieBody } | { ok: false; problems: string[] } {
  const parsed = AdminMovieBody.safeParse({
    title: f.title,
    synopsis: f.synopsis,
    shortSynopsis: f.shortSynopsis,
    durationMin: f.durationMin === '' ? Number.NaN : Number(f.durationMin),
    ageRating: f.ageRating,
    genreIds: f.genreIds,
    posterUrl: f.posterUrl,
    logoUrl: f.logoUrl,
    backdropUrl: f.backdropUrl || null,
    trailerUrl: f.trailerUrl || null,
    tone: f.tone,
    releaseDate: f.releaseDate,
    status: f.status,
  });
  if (parsed.success) return { ok: true, body: parsed.data };
  const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))];
  return {
    ok: false,
    problems: names.map((n) => `${FIELD_LABEL[n] ?? n}: буруу эсвэл дутуу байна`),
  };
}
