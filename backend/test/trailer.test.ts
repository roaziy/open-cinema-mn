import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { makeTestApp } from './helpers';

describe('GET /v1/trailer/:id', () => {
  it('serves a script-free page framing the video, sending its origin', async () => {
    const res = await request(makeTestApp()).get('/v1/trailer/X1aFkAkFASk').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    const csp = res.headers['content-security-policy'] as string;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('frame-src https://www.youtube-nocookie.com');
    expect(csp).not.toContain('script-src');
    expect(res.text).not.toContain('<script');
    expect(res.text).toContain(
      'src="https://www.youtube-nocookie.com/embed/X1aFkAkFASk?autoplay=1&amp;mute=1',
    );
  });

  it('refuses anything that is not a plain video id', async () => {
    const app = makeTestApp();
    await request(app).get("/v1/trailer/abc'%3Balert(1)%2F%2F").expect(404);
    await request(app).get('/v1/trailer/short').expect(404);
  });
});
