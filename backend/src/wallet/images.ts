import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { type Env, env } from '../env';
import { BACKEND_ROOT } from '../lib/paths';

/** Poster pass artwork is 358 x 448 points (4:5); built at @3x and scaled down. */
const ART_W = 1074;
const ART_H = 1344;
/** Generic pass thumbnail is at most 90 points high; the poster is 2:3, so 60 x 90 points. */
const THUMB_W = 180;
const THUMB_H = 270;

export type Sized = { x1: Buffer; x2: Buffer; x3: Buffer };
export type WalletImages = { artwork: Sized; thumbnail: Sized };

const stop = (offset: number, colour: string, opacity: number) =>
  `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`;

/** Gradient stops easing (smoothstep) from clear at 22% of the height to solid at 46%: no visible band where it ends. */
const melt = (colour: string) =>
  Array.from({ length: 9 }, (_, i) => {
    const x = i / 8;
    return stop(0.22 + 0.24 * x, colour, x * x * (3 - 2 * x));
  }).join('');

const PNG = { compressionLevel: 9, adaptiveFiltering: true } as const;

/**
 * Wallet draws the barcode over the middle of the face (about 48% down to 85% of the artwork),
 * so the poster only fills the top half and has melted completely into the pass colour
 * `background` (hex) before the code starts: the subject stays clear and the zone behind the code
 * is a calm, flat colour that continues into the footer.
 */
const POSTER_H = Math.round(ART_H * 0.5);

/** The film title: left-aligned, up to two lines, its bottom edge at 40% of the height. */
const TITLE_BOTTOM = Math.round(ART_H * 0.4);
const TITLE_LEFT = 54;
const TITLE_MAX_W = ART_W - 2 * TITLE_LEFT;
/** Pixels at @3x: 96 is 32 pt on the pass, about the mock's title size. */
const TITLE_MAX_SIZE = 96;
const TITLE_MIN_SIZE = 54;
const SHADOW_PAD = 36;
const FONT_DIR = path.join(BACKEND_ROOT, 'src/wallet/fonts');
const TITLE_FONT = path.join(FONT_DIR, 'Onest-SemiBold.ttf');
// sharp's bundled fontconfig loads no config, so it never sees `fontfile` and falls back to a
// system sans. Point it at one listing our fonts folder; it is read at the first text render.
process.env.FONTCONFIG_FILE ??= path.join(FONT_DIR, 'fonts.conf');

/** Sharp text is Pango markup: the characters that mean something in it are escaped. */
const escapeMarkup = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const renderTitle = (text: string, size: number) =>
  sharp({
    text: {
      // Unstyled sharp text is black.
      text: `<span foreground="white">${escapeMarkup(text)}</span>`,
      fontfile: TITLE_FONT,
      font: `Onest SemiBold ${size}`,
      width: TITLE_MAX_W,
      rgba: true,
      wrap: 'word',
      align: 'left',
    },
  })
    .png()
    .toBuffer({ resolveWithObject: true });

/**
 * The film's title as large white text, bottom-left above the barcode zone, over a soft dark
 * shadow so it stays legible on a bright poster. The size shrinks until the title fits in two
 * lines within the width. Nothing (no title) when it cannot be drawn.
 */
async function titleLayers(title: string): Promise<OverlayOptions[]> {
  try {
    let drawn = await renderTitle(title, TITLE_MIN_SIZE);
    for (let size = TITLE_MAX_SIZE; size > TITLE_MIN_SIZE; size -= 4) {
      const attempt = await renderTitle(title, size);
      if (attempt.info.width <= TITLE_MAX_W && attempt.info.height <= size * 2.7) {
        drawn = attempt;
        break;
      }
    }
    const { width, height } = drawn.info;
    const shadow = await sharp(drawn.data)
      .extend({
        top: SHADOW_PAD,
        bottom: SHADOW_PAD,
        left: SHADOW_PAD,
        right: SHADOW_PAD,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .linear([0, 0, 0, 0.85], [0, 0, 0, 0])
      .blur(14)
      .png()
      .toBuffer();
    const top = Math.max(0, TITLE_BOTTOM - height);
    const at = { left: TITLE_LEFT - SHADOW_PAD, top: Math.max(0, top - SHADOW_PAD) };
    return [
      { input: shadow, ...at },
      { input: shadow, ...at },
      { input: drawn.data, left: TITLE_LEFT, top },
    ].filter(() => width > 0);
  } catch (err) {
    console.warn('wallet title could not be drawn', String(err));
    return [];
  }
}

/**
 * The poster as pass artwork: the top of the poster cover-cropped into the upper half, a dark
 * shade over the top so the header reads, then melting into the flat pass colour.
 */
export async function makeArtwork(
  image: Buffer,
  background: string,
  title?: string | null,
): Promise<Sized> {
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ART_W}" height="${ART_H}"><defs>` +
      `<linearGradient id="t" x1="0" y1="0" x2="0" y2="1">${stop(0, '#000', 0.55)}${stop(0.2, '#000', 0)}</linearGradient>` +
      `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1">${melt(background)}</linearGradient>` +
      `</defs><rect width="${ART_W}" height="${ART_H}" fill="url(#t)"/><rect width="${ART_W}" height="${ART_H}" fill="url(#b)"/></svg>`,
  );
  const poster = await sharp(image)
    .resize(ART_W, POSTER_H, { fit: 'cover', position: 'top' })
    .flatten({ background })
    .png()
    .toBuffer();
  const full = await sharp({
    create: { width: ART_W, height: ART_H, channels: 3, background },
  })
    .composite([
      { input: poster, top: 0, left: 0 },
      { input: overlay },
      ...(title ? await titleLayers(title) : []),
    ])
    .png()
    .toBuffer();
  // Full-colour PNG (Wallet only takes PNG): a palette shows banding in the fade.
  const out = (w: number, h: number) => sharp(full).resize(w, h).png(PNG).toBuffer();
  const [x3, x2, x1] = await Promise.all([
    out(ART_W, ART_H),
    out((ART_W / 3) * 2, (ART_H / 3) * 2),
    out(ART_W / 3, ART_H / 3),
  ]);
  return { x1, x2, x3 };
}

/** The poster as the generic pass thumbnail, 60 x 90 points. */
export async function makeThumbnail(image: Buffer): Promise<Sized> {
  const full = await sharp(image)
    .resize(THUMB_W, THUMB_H, { fit: 'cover', position: 'top' })
    .png()
    .toBuffer();
  const out = (w: number, h: number) => sharp(full).resize(w, h).png(PNG).toBuffer();
  const [x3, x2, x1] = await Promise.all([
    out(THUMB_W, THUMB_H),
    out((THUMB_W / 3) * 2, (THUMB_H / 3) * 2),
    out(THUMB_W / 3, THUMB_H / 3),
  ]);
  return { x1, x2, x3 };
}

const MAX_CACHED = 64;
const cache = new Map<string, Promise<WalletImages | null>>();

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

/** The fixed public origin TMDB serves its posters from. */
const TMDB_ORIGIN = 'https://image.tmdb.org';

/**
 * Poster URLs come from movie records, so the server only fetches from its own storage (the API's
 * /media and the R2 public URL) and TMDB's image host, never follows redirects and caps the size:
 * a movie pointing at any other address gets no artwork instead of making the server request it.
 */
export function trustedImageUrl(
  url: string,
  e: Pick<Env, 'API_PUBLIC_URL' | 'R2_PUBLIC_URL'> = env,
): boolean {
  const origins = [e.API_PUBLIC_URL, e.R2_PUBLIC_URL].flatMap((u) => {
    try {
      return u ? [new URL(u).origin] : [];
    } catch {
      return [];
    }
  });
  origins.push(TMDB_ORIGIN);
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || u.protocol === 'http:') && origins.includes(u.origin);
  } catch {
    return false;
  }
}

async function download(url: string): Promise<Buffer> {
  if (!trustedImageUrl(url)) throw new Error('image is not in a trusted storage');
  const res = await fetch(url, { signal: AbortSignal.timeout(8_000), redirect: 'error' });
  if (!res.ok) throw new Error(`image ${res.status}`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) {
    throw new Error('image too large');
  }
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_IMAGE_BYTES) throw new Error('image too large');
  return body;
}

/**
 * The artwork (with the title) and thumbnail for a film's poster (else its banner), built once per image and pass
 * colour and kept in memory. Null when no image can be fetched or read: the pass is then issued
 * without images (a failure is not cached, so the next pass retries).
 */
export function walletImages(
  urls: readonly (string | null | undefined)[],
  background: string,
  title: string | null | undefined,
  load: (url: string) => Promise<Buffer> = download,
): Promise<WalletImages | null> {
  const candidates = urls.filter((u): u is string => Boolean(u));
  const key = `${candidates.join('|')}|${background}|${title ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = (async () => {
    for (const url of candidates) {
      try {
        const image = await load(url);
        const [artwork, thumbnail] = await Promise.all([
          makeArtwork(image, background, title),
          makeThumbnail(image),
        ]);
        return { artwork, thumbnail };
      } catch (err) {
        console.warn('wallet image could not be built', String(err));
      }
    }
    cache.delete(key);
    return null;
  })();
  cache.set(key, made);
  // ponytail: oldest-first eviction, an LRU only if many films rotate within one process
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
  return made;
}
