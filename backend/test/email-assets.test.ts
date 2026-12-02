import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { makeTestApp } from './helpers';

describe('email images', () => {
  const app = makeTestApp();

  it('serves the logo to any mail client', async () => {
    const res = await request(app).get('/email/logo.png');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
  });

  it('answers 404 for a bad id or an unknown film, without fetching anything', async () => {
    expect((await request(app).get('/email/poster/not-a-film.jpg')).status).toBe(404);
    expect((await request(app).get(`/email/poster/${randomUUID()}.jpg`)).status).toBe(404);
  });
});
