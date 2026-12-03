import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import { DEFAULT_GENRES } from '../src/db/default-genres';
import { genres, movieGenres, movies, staffAccounts } from '../src/db/schema';
import { signAccessToken } from '../src/lib/tokens';
import { importFilms } from '../src/services/movie-import';
import type { TmdbFilm } from '../src/services/tmdb';
import { fixedClock, makeTestApp, one, resetDb } from './helpers';

const NOW = '2026-11-08T10:00:00Z';
const migration = readFileSync(
  fileURLToPath(new URL('../drizzle/0017_managed_genres.sql', import.meta.url)),
  'utf8',
).split('--> statement-breakpoint');
// The migration's seed and conversion statements, run again on whatever rows a test sets up.
const SEED_SQL = migration.find((s) => s.includes('INSERT INTO "genres"')) as string;
const CONVERT_SQL = migration.find((s) => s.includes('INSERT INTO "movie_genres"')) as string;

async function film(title: string, over: Partial<typeof movies.$inferInsert> = {}) {
  const [row] = await db
    .insert(movies)
    .values({
      title,
      durationMin: 100,
      ageRating: 'PG-13',
      posterUrl: 'p.jpg',
      status: 'now',
      releaseDate: '2026-11-01',
      ...over,
    })
    .returning();
  return one(row);
}

async function seedGenres() {
  await db.execute(sql.raw(SEED_SQL));
}

async function setup() {
  const clock = fixedClock(NOW);
  const app = makeTestApp({ clock });
  const admin = one(
    (
      await db
        .insert(staffAccounts)
        .values({ role: 'admin', name: 'A', email: 'a@x.mn' })
        .returning()
    )[0],
  );
  const token = `Bearer ${await signAccessToken(admin, clock())}`;
  const a = (method: 'get' | 'post' | 'patch' | 'delete', path: string): request.Test =>
    request(app)[method](`/v1/admin${path}`).set('Authorization', token);
  return { app, a };
}

const body = {
  title: 'New film',
  durationMin: 95,
  ageRating: 'R',
  posterUrl: 'http://files.test/media/p.jpg',
  logoUrl: 'http://files.test/media/logo.png',
  releaseDate: '2026-12-01',
};

const idOf = async (slug: string) =>
  one((await db.select({ id: genres.id }).from(genres).where(eq(genres.slug, slug)))[0]).id;

beforeEach(resetDb);

describe('migration conversion', () => {
  it('seeds the 19 TMDB genres and links known entries in order, dropping the rest', async () => {
    await seedGenres();
    expect(await db.select().from(genres)).toHaveLength(19);
    const m = await film('Marvel film', {
      genres: ['Action', 'Marvel', ' science fiction ', 'Epic', 'Хүүхэлдэйн', 'action'],
    });
    const empty = await film('Plain');
    await db.execute(sql.raw(CONVERT_SQL));

    const links = await db
      .select({ name: genres.nameMn, position: movieGenres.position })
      .from(movieGenres)
      .innerJoin(genres, eq(genres.id, movieGenres.genreId))
      .where(eq(movieGenres.movieId, m.id))
      .orderBy(movieGenres.position);
    expect(links).toEqual([
      { name: 'Тулаант', position: 0 },
      { name: 'Шинжлэх ухааны уран зөгнөлт', position: 1 },
      { name: 'Хүүхэлдэйн', position: 2 },
    ]);
    const none = await db.select().from(movieGenres).where(eq(movieGenres.movieId, empty.id));
    expect(none).toEqual([]);
  });

  it('seeds the same genres the demo seed and TMDB mapping use', async () => {
    await seedGenres();
    const rows = await db.select().from(genres);
    const key = (g: { slug: string; nameMn: string; nameEn: string; tmdbId: number | null }) =>
      [g.slug, g.nameMn, g.nameEn, g.tmdbId].join('|');
    expect(rows.map(key).sort()).toEqual(DEFAULT_GENRES.map(key).sort());
  });

  it('keeps at most 5 genres per film', async () => {
    await seedGenres();
    const m = await film('Many', {
      genres: ['Action', 'Adventure', 'Comedy', 'Crime', 'Drama', 'Horror', 'War'],
    });
    await db.execute(sql.raw(CONVERT_SQL));
    const rows = await db.select().from(movieGenres).where(eq(movieGenres.movieId, m.id));
    expect(rows.map((r) => r.position).sort()).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('admin genres', () => {
  it('creates, renames, reorders, hides and lists with movie counts; rejects duplicates', async () => {
    const { a } = await setup();
    const made = await a('post', '/genres')
      .send({ nameMn: 'Спорт', nameEn: 'Sport Drama' })
      .expect(201);
    expect(made.body).toMatchObject({
      slug: 'sport-drama',
      nameMn: 'Спорт',
      hidden: false,
      movieCount: 0,
    });
    expect((await a('post', '/genres').send({ nameMn: 'Өөр', nameEn: 'sport drama' })).status).toBe(
      409,
    );
    const dup = await a('post', '/genres').send({ nameMn: 'спорт', nameEn: 'Other' }).expect(409);
    expect(dup.body.error).toBe('genre_exists');
    await a('post', '/genres').send({ nameMn: '', nameEn: 'x' }).expect(400);
    await a('post', '/genres').send({ nameMn: 'Тэмдэг', nameEn: '!!!' }).expect(400);

    await a('post', '/genres').send({ nameMn: 'Хоёр', nameEn: 'Two' }).expect(201);
    const renamed = await a('patch', `/genres/${made.body.id}`)
      .send({ nameMn: 'Спортын', sort: 5, hidden: true })
      .expect(200);
    expect(renamed.body).toMatchObject({ nameMn: 'Спортын', sort: 5, hidden: true });
    expect((await a('patch', `/genres/${made.body.id}`).send({ nameMn: 'Хоёр' })).body.error).toBe(
      'genre_exists',
    );
    await a('patch', `/genres/${crypto.randomUUID()}`).send({ hidden: true }).expect(404);

    const list = await a('get', '/genres').expect(200);
    expect(list.body.map((g: { nameMn: string }) => g.nameMn)).toEqual(['Спортын', 'Хоёр']);
  });

  it('deletes an unused genre but answers 409 genre_in_use for one a film uses', async () => {
    const { a } = await setup();
    const used = await a('post', '/genres').send({ nameMn: 'Нэг', nameEn: 'One' }).expect(201);
    const free = await a('post', '/genres').send({ nameMn: 'Хоёр', nameEn: 'Two' }).expect(201);
    await a('post', '/movies')
      .send({ ...body, genreIds: [used.body.id] })
      .expect(201);
    const busy = await a('delete', `/genres/${used.body.id}`).expect(409);
    expect(busy.body.error).toBe('genre_in_use');
    await a('delete', `/genres/${free.body.id}`).expect(204);
    await a('delete', `/genres/${free.body.id}`).expect(404);
    const list = await a('get', '/genres').expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].movieCount).toBe(1);
  });

  it('is admin only', async () => {
    const { app } = await setup();
    await request(app).get('/v1/admin/genres').expect(401);
  });
});

describe('movie genres', () => {
  it('saves genreIds in order; the catalog lists names main first with English alongside', async () => {
    await seedGenres();
    const { a, app } = await setup();
    const drama = await idOf('drama');
    const action = await idOf('action');
    const horror = await idOf('horror');
    const made = await a('post', '/movies')
      .send({ ...body, status: 'now', genreIds: [drama, action, horror] })
      .expect(201);
    expect(made.body.genreIds).toEqual([drama, action, horror]);
    expect(made.body.genres).toEqual(['Драм', 'Тулаант', 'Аймшгийн']);
    // The legacy column mirrors the Mongolian names for old readers.
    expect(one((await db.select().from(movies))[0]).genres).toEqual([
      'Драм',
      'Тулаант',
      'Аймшгийн',
    ]);

    const pub = await request(app).get(`/v1/movies/${made.body.id}`).expect(200);
    expect(pub.body.genres).toEqual(['Драм', 'Тулаант', 'Аймшгийн']);
    expect(pub.body.genresEn).toEqual(['Drama', 'Action', 'Horror']);

    // Making another genre main is a reorder through PATCH; omitting genreIds leaves them alone.
    const patched = await a('patch', `/movies/${made.body.id}`)
      .send({ genreIds: [action, drama] })
      .expect(200);
    expect(patched.body.genres).toEqual(['Тулаант', 'Драм']);
    await a('patch', `/movies/${made.body.id}`).send({ title: 'Renamed' }).expect(200);
    const list = await request(app).get('/v1/movies?status=now').expect(200);
    expect(list.body[0].genres).toEqual(['Тулаант', 'Драм']);
    await a('patch', `/movies/${made.body.id}`).send({ genreIds: [] }).expect(200);
    expect((await request(app).get(`/v1/movies/${made.body.id}`)).body.genres).toEqual([]);
  });

  it('rejects unknown, duplicate and more than 5 genre ids with 400 and writes nothing', async () => {
    await seedGenres();
    const { a } = await setup();
    const drama = await idOf('drama');
    const six = (await db.select({ id: genres.id }).from(genres).limit(6)).map((g) => g.id);
    const unknown = await a('post', '/movies')
      .send({ ...body, genreIds: [drama, crypto.randomUUID()] })
      .expect(400);
    expect(unknown.body.error).toBe('unknown_genre');
    await a('post', '/movies')
      .send({ ...body, genreIds: [drama, drama] })
      .expect(400);
    await a('post', '/movies')
      .send({ ...body, genreIds: six })
      .expect(400);
    expect(await db.select().from(movies)).toEqual([]);

    const ok = await a('post', '/movies')
      .send({ ...body, genreIds: [drama] })
      .expect(201);
    await a('patch', `/movies/${ok.body.id}`)
      .send({ genreIds: [crypto.randomUUID()] })
      .expect(400);
    expect((await a('get', `/movies/${ok.body.id}`)).body.genreIds).toEqual([drama]);
  });

  it('never shows a hidden genre publicly, but the admin still sees it on the film', async () => {
    await seedGenres();
    const { a, app } = await setup();
    const drama = await idOf('drama');
    const war = await idOf('war');
    const made = await a('post', '/movies')
      .send({ ...body, status: 'now', genreIds: [war, drama] })
      .expect(201);
    await a('patch', `/genres/${war}`).send({ hidden: true }).expect(200);
    const pub = await request(app).get(`/v1/movies/${made.body.id}`).expect(200);
    expect(pub.body.genres).toEqual(['Драм']);
    expect(pub.body.genresEn).toEqual(['Drama']);
    const admin = await a('get', `/movies/${made.body.id}`).expect(200);
    expect(admin.body.genreIds).toEqual([war, drama]);
  });
});

describe('TMDB import genres', () => {
  const tmdbFilm = (genreTmdbIds: number[]): TmdbFilm => ({
    tmdbId: 1,
    title: 'Film',
    synopsis: 'x',
    durationMin: 110,
    ageRating: 'PG-13',
    genreTmdbIds,
    posterPath: '/p.jpg',
    backdropPath: null,
    trailerUrl: null,
    releaseDate: '2026-11-01',
    status: 'now',
  });
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  const storage = { put: async (key: string) => `https://media.example.com/${key}` };
  const run = (f: TmdbFilm) =>
    importFilms(db, storage, [f], { now: new Date(NOW), download: async () => png });

  it('maps TMDB ids in TMDB order, skipping unknown and hidden ones', async () => {
    await seedGenres();
    await db.update(genres).set({ hidden: true }).where(eq(genres.tmdbId, 27));
    await run(tmdbFilm([878, 1234, 27, 28]));
    const m = one((await db.select().from(movies))[0]);
    const links = await db
      .select({ name: genres.nameMn })
      .from(movieGenres)
      .innerJoin(genres, eq(genres.id, movieGenres.genreId))
      .where(eq(movieGenres.movieId, m.id))
      .orderBy(movieGenres.position);
    expect(links.map((l) => l.name)).toEqual(['Шинжлэх ухааны уран зөгнөлт', 'Тулаант']);
    expect(m.genres).toEqual(['Шинжлэх ухааны уран зөгнөлт', 'Тулаант']);

    // A re-run replaces the links instead of stacking them.
    await run(tmdbFilm([28]));
    const again = await db.select().from(movieGenres).where(eq(movieGenres.movieId, m.id));
    expect(again).toHaveLength(1);
  });
});
