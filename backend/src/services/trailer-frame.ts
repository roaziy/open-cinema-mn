import sharp from 'sharp';

/**
 * Where a trailer's picture sits inside YouTube's 16:9 frame, as fractions of it. Many trailers
 * carry black bars of their own: letterboxed "scope" films, and some windowboxed with bars on
 * every side. The app's banner sizes its player so this box, not the whole frame, covers it.
 */
export type PictureBox = { x: number; y: number; w: number; h: number };

/** A pixel this bright or brighter (0-255) is picture, not a black bar. */
const LIT = 28;
/** A row or column is picture once this share of its pixels is lit (JPEG noise stays below). */
const SHARE = 0.04;
/** A box smaller than this on either side is a dark scene, not bars: keep the whole frame. */
const MIN_SIDE = 0.35;

const FULL: PictureBox = { x: 0, y: 0, w: 1, h: 1 };
const TIMEOUT_MS = 4_000;

/** The lit box of one greyscale image (`data` is width × height bytes), or null when all dark. */
function litBox(data: Uint8Array, width: number, height: number): PictureBox | null {
  const rows = new Array<number>(height).fill(0);
  const cols = new Array<number>(width).fill(0);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[y * width + x] ?? 0) >= LIT) {
        rows[y] = (rows[y] ?? 0) + 1;
        cols[x] = (cols[x] ?? 0) + 1;
      }
    }
  }
  const top = rows.findIndex((n) => n >= width * SHARE);
  const left = cols.findIndex((n) => n >= height * SHARE);
  if (top < 0 || left < 0) return null;
  const bottom = height - 1 - [...rows].reverse().findIndex((n) => n >= width * SHARE);
  const right = width - 1 - [...cols].reverse().findIndex((n) => n >= height * SHARE);
  return {
    x: left / width,
    y: top / height,
    w: (right - left + 1) / width,
    h: (bottom - top + 1) / height,
  };
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)] ?? 0;
};

/**
 * The picture box of a trailer from a few of its frames: each frame's lit box, then the median of
 * each edge, so one dark or full-bleed shot does not decide it. The whole frame when the frames
 * are unreadable, all dark, or the box comes out implausibly small.
 */
export async function pictureBox(frames: Buffer[]): Promise<PictureBox> {
  const boxes: PictureBox[] = [];
  for (const frame of frames) {
    try {
      const { data, info } = await sharp(frame)
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const box = litBox(data, info.width, info.height);
      if (box) boxes.push(box);
    } catch {
      // An unreadable frame says nothing.
    }
  }
  if (boxes.length === 0) return FULL;
  const left = median(boxes.map((b) => b.x));
  const top = median(boxes.map((b) => b.y));
  const right = median(boxes.map((b) => b.x + b.w));
  const bottom = median(boxes.map((b) => b.y + b.h));
  const box = { x: left, y: top, w: right - left, h: bottom - top };
  if (box.w < MIN_SIDE || box.h < MIN_SIDE) return FULL;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return { x: round(box.x), y: round(box.y), w: round(box.w), h: round(box.h) };
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** YouTube's three automatic 16:9 frames of a video (at about a quarter, half, three quarters). */
export async function trailerFrames(id: string, fetchFn: FetchFn = fetch): Promise<Buffer[]> {
  const got = await Promise.all(
    [1, 2, 3].map(async (n) => {
      try {
        const res = await fetchFn(`https://i.ytimg.com/vi/${id}/mq${n}.jpg`, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
      } catch {
        return null;
      }
    }),
  );
  return got.flatMap((b) => (b ? [b] : []));
}
