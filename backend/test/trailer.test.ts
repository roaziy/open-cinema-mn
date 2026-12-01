import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { makeTestApp } from './helpers';

describe('GET /v1/trailer/:id', () => {
  it('serves a player page for a YouTube id, locked to YouTube and sending its origin', async () => {
    const res = await request(makeTestApp()).get('/v1/trailer/X1aFkAkFASk').expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    const csp = res.headers['content-security-policy'] as string;
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain('frame-src https://www.youtube-nocookie.com https://www.youtube.com');
    const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(res.text).toContain(`nonce="${nonce}"`);
    expect(res.text).toContain("videoId:'X1aFkAkFASk'");
  });

  it('gives every page its own nonce', async () => {
    const app = makeTestApp();
    const a = await request(app).get('/v1/trailer/X1aFkAkFASk');
    const b = await request(app).get('/v1/trailer/X1aFkAkFASk');
    expect(a.headers['content-security-policy']).not.toBe(b.headers['content-security-policy']);
  });

  it('refuses anything that is not a plain video id', async () => {
    const app = makeTestApp();
    await request(app).get("/v1/trailer/abc'%3Balert(1)%2F%2F").expect(404);
    await request(app).get('/v1/trailer/short').expect(404);
  });
});
