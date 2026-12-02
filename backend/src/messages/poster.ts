import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../db/client';
import { movies } from '../db/schema';
import { download } from '../wallet/strip';

/** 3x the 84 x 126 the order email draws. */
const W = 252;
const H = 378;
const MAX_CACHED = 64;
const cache = new Map<string, Promise<Buffer | null>>();

/**
 * A film's poster, small, served from the API's own host for the order email: mail clients fetch
 * images from their own servers, and the media host turns some of them away. Null when the film or
 * its poster cannot be had. Built once per poster URL (a new poster gets a new URL).
 */
export async function emailPoster(db: Db, movieId: string): Promise<Buffer | null> {
  const [m] = await db
    .select({ posterUrl: movies.posterUrl })
    .from(movies)
    .where(eq(movies.id, movieId))
    .limit(1);
  if (!m) return null;
  const hit = cache.get(m.posterUrl);
  if (hit) return hit;
  const made = download(m.posterUrl)
    .then((image) => sharp(image).resize(W, H, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer())
    .catch((err) => {
      console.warn('email poster could not be built', String(err));
      cache.delete(m.posterUrl);
      return null;
    });
  cache.set(m.posterUrl, made);
  // ponytail: oldest-first eviction, an LRU only if many films rotate within one process
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
  return made;
}
