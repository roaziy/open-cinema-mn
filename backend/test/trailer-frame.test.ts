import express from 'express';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTrailerRouter } from '../src/routes/trailer';
import { pictureBox } from '../src/services/trailer-frame';

/** A 320×180 frame: black, with a mid-grey picture at (x, y, w, h) in pixels. */
async function frame(x: number, y: number, w: number, h: number): Promise<Buffer> {
  const picture = await sharp({
    create: { width: w, height: h, channels: 3, background: { r: 120, g: 110, b: 100 } },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width: 320, height: 180, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .composite([{ input: picture, left: x, top: y }])
    .jpeg()
    .toBuffer();
}

describe('pictureBox', () => {
  it('finds a windowboxed picture: the median of each edge over the frames', async () => {
    const box = await pictureBox([
      await frame(30, 37, 260, 106),
      await frame(30, 37, 260, 106),
      await frame(0, 0, 320, 180), // one full-bleed shot does not decide it
    ]);
    expect(box.x).toBeCloseTo(30 / 320, 2);
    expect(box.y).toBeCloseTo(37 / 180, 2);
    expect(box.w).toBeCloseTo(260 / 320, 2);
    expect(box.h).toBeCloseTo(106 / 180, 2);
  });

  it('finds a letterboxed scope picture', async () => {
    const box = await pictureBox([await frame(0, 23, 320, 134)]);
    expect(box.x).toBe(0);
    expect(box.w).toBe(1);
    expect(box.y).toBeCloseTo(23 / 180, 2);
    expect(box.h).toBeCloseTo(134 / 180, 2);
  });

  it('keeps the whole frame for dark, tiny or unreadable frames', async () => {
    expect(await pictureBox([await frame(150, 80, 20, 20)])).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(await pictureBox([Buffer.from('not an image')])).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(await pictureBox([])).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});

describe('GET /v1/trailer/:id/frame', () => {
  it("answers the picture box from YouTube's frames, and 404 for a bad id", async () => {
    const img = await frame(0, 23, 320, 134);
    const seen: string[] = [];
    const app = express().use(
      '/v1',
      createTrailerRouter({
        fetchFn: async (url) => {
          seen.push(url);
          return new Response(img);
        },
      }),
    );
    const res = await request(app).get('/v1/trailer/kw0YhiqOPFg/frame').expect(200);
    expect(res.body.h).toBeCloseTo(134 / 180, 2);
    expect(seen).toEqual([1, 2, 3].map((n) => `https://i.ytimg.com/vi/kw0YhiqOPFg/mq${n}.jpg`));
    await request(app).get('/v1/trailer/kw0YhiqOPFg/frame').expect(200);
    expect(seen).toHaveLength(3); // worked out once
    await request(app).get('/v1/trailer/bad%22id/frame').expect(404);
  });
});
