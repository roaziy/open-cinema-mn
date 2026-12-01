import { Router } from 'express';
import { notFound } from '../lib/errors';

/** A YouTube video id, as the TMDB import checks it. Strict: it goes into the page as is. */
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * The page the app's movie banner loads to play a trailer silently behind its key art.
 *
 * YouTube refuses an embed that does not say which site embeds it (player error 153), and the
 * app's WebView loading YouTube directly sends no referrer. Served from here, the player sits in
 * a page with this API's origin and sends it. The page is only that frame, in the HTML itself so
 * the player starts loading at once. The app does the rest from inside the player's frame (it
 * hides YouTube's controls and captions and says when the picture is really playing).
 */
function page(id: string): string {
  const src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&amp;mute=1&amp;playsinline=1&amp;controls=0&amp;rel=0&amp;iv_load_policy=3&amp;disablekb=1&amp;fs=0`;
  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}iframe{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}</style>
</head><body>
<iframe src="${src}" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe>
</body></html>`;
}

export function createTrailerRouter(): Router {
  const r = Router();
  r.get('/trailer/:id', (req, res) => {
    const id = req.params.id;
    if (!YOUTUBE_ID.test(id)) throw notFound();
    res
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        // Replaces the API's default policy: no script at all, one frame, YouTube's.
        'Content-Security-Policy': [
          "default-src 'none'",
          'frame-src https://www.youtube-nocookie.com',
          "style-src 'unsafe-inline'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; '),
        // The API's default (no-referrer) is what YouTube rejects; send our origin, nothing more.
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(page(id));
  });
  return r;
}
