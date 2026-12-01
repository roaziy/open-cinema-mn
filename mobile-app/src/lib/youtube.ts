/** A YouTube video id, as the backend's TMDB import also checks it. */
const ID = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * The video id of a YouTube link (watch?v=, youtu.be/, embed/, shorts/), or null for anything
 * else. Strict on purpose: the id goes into a URL the app loads.
 */
export function youtubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id =
      u.pathname === '/watch'
        ? u.searchParams.get('v')
        : (u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1] ?? null);
  }
  return id && ID.test(id) ? id : null;
}
