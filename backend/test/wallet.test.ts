import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { makeArtwork, makeThumbnail, trustedImageUrl, walletImages } from '../src/wallet/images';
import { headerTime, passColours, ubIso } from '../src/wallet/pass';

const luminance = (rgb: string) => {
  const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(Number).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe('passColours', () => {
  it('darkens a light film colour until white text reads, labels stay lighter', () => {
    for (const tone of ['#3B7C99', '#F2C14E', '#FFFFFF', '#0B0B0D']) {
      const c = passColours(tone);
      expect(luminance(c.background)).toBeLessThanOrEqual(0.035);
      expect(luminance(c.label)).toBeGreaterThan(luminance(c.background));
      expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('ubIso', () => {
  it('writes the showtime as Ulaanbaatar wall-clock time with its offset', () => {
    expect(ubIso('2026-11-12T06:45:00.000Z')).toBe('2026-11-12T14:45:00+08:00');
    expect(ubIso('2026-11-12T20:30:00.000Z')).toBe('2026-11-13T04:30:00+08:00');
  });

  it('gives the header a compact day.month and 24-hour time', () => {
    expect(headerTime('2026-11-12T06:45:00.000Z')).toBe('12.11 · 14:45');
    expect(headerTime('2026-12-31T17:05:00.000Z')).toBe('01.01 · 01:05');
  });
});

const solid = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();

describe('makeArtwork', () => {
  it('builds the three Wallet sizes: shaded at the top, melted into the pass colour before the code', async () => {
    const artwork = await makeArtwork(await solid(600, 900, '#f0e0d0'), '#102030');
    const sizes = await Promise.all(
      [artwork.x1, artwork.x2, artwork.x3].map((b) => sharp(b).metadata()),
    );
    expect(sizes.map((m) => [m.width, m.height])).toEqual([
      [358, 448],
      [716, 896],
      [1074, 1344],
    ]);
    const { data, info } = await sharp(artwork.x3)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const px = (y: number) => [...data.subarray(y * info.width * 3, y * info.width * 3 + 3)];
    // The top is darkened by the shade, the middle is the poster, the bottom is the pass colour.
    expect(px(0)[0] ?? 255).toBeLessThan(0xf0 * 0.6);
    expect(px(Math.floor(info.height * 0.21))).toEqual([0xf0, 0xe0, 0xd0]);
    // The code sits from about 48% down: the zone behind it is already the flat pass colour.
    const behindCode = px(Math.floor(info.height * 0.5));
    expect(
      Math.max(...behindCode.map((c, i) => Math.abs(c - ([0x10, 0x20, 0x30][i] ?? 0)))),
    ).toBeLessThanOrEqual(3);
    const bottom = px(info.height - 1);
    expect(
      Math.max(...bottom.map((c, i) => Math.abs(c - ([0x10, 0x20, 0x30][i] ?? 0)))),
    ).toBeLessThanOrEqual(3);
  });
});

describe('makeArtwork title', () => {
  it('draws long Cyrillic and short titles above the code zone, which stays flat', async () => {
    const poster = await solid(600, 900, '#304050');
    const raw = (b: Buffer) => sharp(b).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const [plain, long, short] = await Promise.all([
      makeArtwork(poster, '#102030'),
      makeArtwork(poster, '#102030', 'Галзуу Макс: Уурын зам & <Дэлхий>'),
      makeArtwork(poster, '#102030', 'Cycle'),
    ]);
    const base = await raw(plain.x3);
    for (const art of [long, short]) {
      const { data, info } = await raw(art.x3);
      expect(data.equals(base.data)).toBe(false);
      // The title ends at 40% of the height: the barcode zone below it stays flat pass colour.
      const row = Math.floor(info.height * 0.48);
      const px = [...data.subarray(row * info.width * 3 + 300, row * info.width * 3 + 303)];
      expect(
        Math.max(...px.map((c, i) => Math.abs(c - ([0x10, 0x20, 0x30][i] ?? 0)))),
      ).toBeLessThanOrEqual(3);
    }
  });
});

describe('makeThumbnail', () => {
  it('builds the poster as a 60 x 90 point thumbnail at three scales', async () => {
    const thumb = await makeThumbnail(await solid(960, 540, '#335577'));
    const sizes = await Promise.all([thumb.x1, thumb.x2, thumb.x3].map((b) => sharp(b).metadata()));
    expect(sizes.map((m) => [m.width, m.height])).toEqual([
      [60, 90],
      [120, 180],
      [180, 270],
    ]);
  });
});

describe('walletImages', () => {
  it('builds once per poster and colour', async () => {
    let calls = 0;
    const load = async () => {
      calls++;
      return solid(400, 600, '#555');
    };
    const a = await walletImages(['https://x/poster-once.png'], '#101010', 'Title', load);
    const b = await walletImages(['https://x/poster-once.png'], '#101010', 'Title', load);
    expect(a).not.toBeNull();
    expect(b).toBe(a);
    expect(calls).toBe(1);
  });

  it('falls back to the banner when the poster cannot be loaded', async () => {
    const load = async (url: string) => {
      if (url.includes('poster')) throw new Error('404');
      return solid(400, 200, '#555');
    };
    expect(
      await walletImages(
        ['https://x/poster-gone.png', 'https://x/banner.png'],
        '#101010',
        'Title',
        load,
      ),
    ).not.toBeNull();
  });

  it('issues no images when nothing can be loaded, and retries next time', async () => {
    let calls = 0;
    const failing = async () => {
      calls++;
      throw new Error('404');
    };
    expect(await walletImages(['https://x/missing.png'], '#101010', 'Title', failing)).toBeNull();
    expect(await walletImages(['https://x/missing.png'], '#101010', 'Title', failing)).toBeNull();
    expect(calls).toBe(2);
  });
});

describe('trustedImageUrl', () => {
  const e = { API_PUBLIC_URL: 'http://localhost:8080', R2_PUBLIC_URL: 'https://media.example.com' };

  it('allows this server’s own storage', () => {
    expect(trustedImageUrl('http://localhost:8080/media/posters/a.png', e)).toBe(true);
    expect(trustedImageUrl('https://media.example.com/media/x.png', e)).toBe(true);
  });

  it('also allows the public TMDB image host, over its own origin only', () => {
    expect(trustedImageUrl('https://image.tmdb.org/t/p/w780/a.jpg', e)).toBe(true);
    expect(trustedImageUrl('http://image.tmdb.org/t/p/w780/a.jpg', e)).toBe(false);
    expect(trustedImageUrl('https://image.tmdb.org.evil.example/a.jpg', e)).toBe(false);
    expect(trustedImageUrl('https://tmdb.org/a.jpg', e)).toBe(false);
  });

  it('refuses any other address, including internal ones', () => {
    for (const url of [
      'http://169.254.169.254/latest/meta-data',
      'http://127.0.0.1:5432/',
      'https://evil.example.com/a.png',
      'http://media.example.com/x.png',
      'file:///etc/passwd',
      'not a url',
    ]) {
      expect(trustedImageUrl(url, e)).toBe(false);
    }
    expect(
      trustedImageUrl('https://media.example.com/x.png', { ...e, R2_PUBLIC_URL: undefined }),
    ).toBe(false);
  });
});
