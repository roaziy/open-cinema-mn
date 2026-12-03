import { eq } from 'drizzle-orm';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import { appSettings, movies, staffAccounts } from '../src/db/schema';
import { signAccessToken } from '../src/lib/tokens';
import { fixedClock, makeTestApp, one, resetDb } from './helpers';

const clock = fixedClock('2026-11-08T04:00:00Z');

async function film(title: string, status: 'now' | 'soon' | 'archived', releaseDate: string) {
  const [m] = await db
    .insert(movies)
    .values({
      title,
      status,
      releaseDate,
      durationMin: 100,
      ageRating: 'PG-13',
      posterUrl: `http://x/${title}.png`,
    })
    .returning();
  return one(m);
}

async function setup() {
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
  const put = (body: unknown) =>
    request(app)
      .put('/v1/admin/settings/trending')
      .set('Authorization', token)
      .send(body as object);
  const get = () => request(app).get('/v1/admin/settings/trending').set('Authorization', token);
  const pub = async (): Promise<string[]> =>
    (await request(app).get('/v1/movies/trending').expect(200)).body.map(
      (m: { title: string }) => m.title,
    );
  return { put, get, pub };
}

describe('trending setting', () => {
  let ids: Record<string, string>;
  beforeEach(async () => {
    await resetDb();
    ids = {};
    // With no sales the auto order is the release nearest today: Alpha, Bravo, Charlie, Delta.
    for (const [t, d] of [
      ['Alpha', '2026-11-07'],
      ['Bravo', '2026-11-01'],
      ['Charlie', '2026-10-01'],
      ['Delta', '2026-09-01'],
    ] as const) {
      ids[t] = (await film(t, 'now', d)).id;
    }
    ids.Gone = (await film('Gone', 'archived', '2026-11-08')).id;
  });

  it('is the old behaviour when no setting is stored', async () => {
    const { pub, get } = await setup();
    expect(await pub()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    const res = await get().expect(200);
    expect(res.body.mode).toBe('auto');
    expect(res.body.movieIds).toEqual([]);
  });

  it('puts manual picks first in order, then fills with one auto film', async () => {
    const { put, pub } = await setup();
    await put({ mode: 'manual', movieIds: [ids.Delta, ids.Charlie] }).expect(200);
    expect(await pub()).toEqual(['Delta', 'Charlie', 'Alpha']);
  });

  it('skips an archived pick and fills it without repeating a film', async () => {
    const { put, pub } = await setup();
    await put({ mode: 'manual', movieIds: [ids.Bravo, ids.Delta] }).expect(200);
    // Archived after it was picked.
    await db.update(movies).set({ status: 'archived' }).where(eq(movies.id, ids.Delta));
    expect(await pub()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  });

  it('ignores the picks in auto mode', async () => {
    const { put, pub } = await setup();
    await put({ mode: 'auto', movieIds: [ids.Delta] }).expect(200);
    expect(await pub()).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  it('rejects bad input', async () => {
    const { put } = await setup();
    await put({ mode: 'manual', movieIds: [ids.Alpha, ids.Bravo, ids.Charlie, ids.Delta] }).expect(
      400,
    );
    await put({ mode: 'manual', movieIds: [ids.Alpha, ids.Alpha] }).expect(400);
    await put({ mode: 'sideways', movieIds: [] }).expect(400);
    await put({ mode: 'manual', movieIds: [ids.Gone] }).expect(400);
    await put({ mode: 'manual', movieIds: ['00000000-0000-4000-8000-000000000000'] }).expect(400);
    expect(await db.select().from(appSettings)).toHaveLength(0);
  });

  it('previews exactly what the public endpoint returns', async () => {
    const { put, get, pub } = await setup();
    const saved = await put({ mode: 'manual', movieIds: [ids.Delta] }).expect(200);
    const read = await get().expect(200);
    expect(saved.body).toEqual(read.body);
    expect(read.body.movieIds).toEqual([ids.Delta]);
    expect(read.body.preview.map((p: { title: string }) => p.title)).toEqual(await pub());
    expect(read.body.preview[0]).toEqual({
      id: ids.Delta,
      title: 'Delta',
      posterUrl: 'http://x/Delta.png',
      status: 'now',
    });
  });

  it('is admin only', async () => {
    const { pub } = await setup();
    await request(makeTestApp({ clock })).get('/v1/admin/settings/trending').expect(401);
    expect(await pub()).toHaveLength(3);
  });
});
