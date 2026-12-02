import { z } from 'zod';

/** Where the picture sits in YouTube's 16:9 frame, as fractions of it (the API reads it). */
export const PictureBoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
});
export type PictureBox = z.infer<typeof PictureBoxSchema>;
/**
 * Until (or unless) the API says: a 2.4:1 "scope" picture, letterboxed in the middle of the
 * frame, the widest a trailer usually is.
 */
export const SCOPE: PictureBox = { x: 0, y: (1 - 16 / 9 / 2.4) / 2, w: 1, h: 16 / 9 / 2.4 };

/**
 * The player's size and place so the picture, not the whole frame, covers a `width` × `height`
 * banner, centred: a trailer's own black bars (letterbox, or windowbox on every side) fall
 * outside the banner. The picture is scaled no further than that.
 */
export function coverPicture(box: PictureBox, width: number, height: number) {
  const w = Math.round(Math.max(width / box.w, height / (box.h * (9 / 16))));
  const h = Math.round((w * 9) / 16);
  return {
    width: w,
    height: h,
    left: Math.round(width / 2 - (box.x + box.w / 2) * w),
    top: Math.round(height / 2 - (box.y + box.h / 2) * h),
  };
}
