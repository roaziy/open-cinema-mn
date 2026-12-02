import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BranchSchema,
  type BranchShowtimes,
  BranchShowtimesSchema,
  type MovieDetail,
  MovieDetailSchema,
  type MovieShowtimes,
  MovieShowtimesSchema,
  type MovieSummary,
  MovieSummarySchema,
} from '@/shared';
import { api } from './api';

/** `presale`: not yet open, but a show can already be booked (a subset of `soon`). */
export type MovieList = 'now' | 'soon' | 'presale';

/** The catalog is public: browsing must not create a guest account. The first hold does. */
export const catalogKeys = {
  branches: ['branches'] as const,
  movies: (status: MovieList) => ['movies', status] as const,
  trending: ['movies', 'trending'] as const,
  branchDay: (id: string, date: string) => ['branch-day', id, date] as const,
  movie: (id: string) => ['movie', id] as const,
  showtimes: (id: string, date: string) => ['showtimes', id, date] as const,
};

export function useBranches() {
  return useQuery({
    queryKey: catalogKeys.branches,
    queryFn: async () => BranchSchema.array().parse(await api('/branches', { auth: false })),
    staleTime: 5 * 60_000,
  });
}

export function useMovies(status: MovieList) {
  return useQuery({
    queryKey: catalogKeys.movies(status),
    queryFn: async () =>
      MovieSummarySchema.array().parse(await api(`/movies?status=${status}`, { auth: false })),
    // An API from before pre-order lists refuses `presale`: no point asking three more times.
    retry: status === 'presale' ? false : undefined,
  });
}

async function fetchBranchDay(id: string, date: string): Promise<MovieShowtimes[]> {
  return MovieShowtimesSchema.array().parse(
    await api(`/branches/${id}/showtimes?date=${date}`, { auth: false }),
  );
}

/** A cinema's day: each film with its showtimes. Absent on an API from before it existed. */
export function useBranchDay(id: string, date: string) {
  return useQuery({
    queryKey: catalogKeys.branchDay(id, date),
    queryFn: () => fetchBranchDay(id, date),
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** Days (of `days`) the cinema has shows on; shares the cache with useBranchDay. */
export function useBranchShowDays(id: string, days: string[]): string[] {
  const results = useQueries({
    queries: days.map((date) => ({
      queryKey: catalogKeys.branchDay(id, date),
      queryFn: () => fetchBranchDay(id, date),
      retry: false,
    })),
  });
  return days.filter((_, i) => (results[i]?.data ?? []).length > 0);
}

/** The three trending films, with their trailers. Absent on an API from before it existed. */
export function useTrending() {
  return useQuery({
    queryKey: catalogKeys.trending,
    queryFn: async () =>
      MovieDetailSchema.array().parse(await api('/movies/trending', { auth: false })),
    retry: false,
  });
}

export function useMovie(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: catalogKeys.movie(id),
    queryFn: async () => MovieDetailSchema.parse(await api(`/movies/${id}`, { auth: false })),
    // Opened from a list, the film is already known: draw its page (and the zoom's landing
    // art) at once from that, the trailer link coming with the full detail.
    placeholderData: (): MovieDetail | undefined => {
      for (const [, list] of qc.getQueriesData<MovieSummary[]>({ queryKey: ['movies'] })) {
        const m = list?.find((x) => x.id === id);
        if (m) return { trailerUrl: null, ...m };
      }
      return undefined;
    },
  });
}

async function fetchShowtimes(id: string, date: string): Promise<BranchShowtimes[]> {
  return BranchShowtimesSchema.array().parse(
    await api(`/movies/${id}/showtimes?date=${date}`, { auth: false }),
  );
}

export function useShowtimes(id: string, date: string) {
  return useQuery({
    queryKey: catalogKeys.showtimes(id, date),
    queryFn: () => fetchShowtimes(id, date),
    placeholderData: keepPreviousData,
  });
}

/**
 * Cheapest standard price among slots that still have seats over the given days
 * (null while loading, on failure, or when nothing is bookable). Shares the showtimes cache.
 */
/** Days (of `days`) that have at least one showing; shares the cache with useFromPrice. */
export function useShowDays(id: string, days: string[], enabled: boolean): string[] {
  return useShowWeek(id, days, enabled).days;
}

/** The days with showings, plus whether every day of the week has finished loading. */
export function useShowWeek(
  id: string,
  days: string[],
  enabled: boolean,
): { days: string[]; settled: boolean } {
  const results = useQueries({
    queries: days.map((date) => ({
      queryKey: catalogKeys.showtimes(id, date),
      queryFn: () => fetchShowtimes(id, date),
      enabled,
    })),
  });
  return {
    days: days.filter((_, i) => (results[i]?.data ?? []).some((b) => b.showtimes.length > 0)),
    settled: enabled && results.every((r) => !r.isPending),
  };
}

export function useFromPrice(id: string, days: string[], enabled: boolean): number | null {
  const results = useQueries({
    queries: days.map((date) => ({
      queryKey: catalogKeys.showtimes(id, date),
      queryFn: () => fetchShowtimes(id, date),
      enabled,
    })),
  });
  const prices = results.flatMap((r) =>
    (r.data ?? []).flatMap((b) =>
      b.showtimes.filter((s) => s.seatsLeft > 0).map((s) => s.priceStandard),
    ),
  );
  return prices.length > 0 ? Math.min(...prices) : null;
}
