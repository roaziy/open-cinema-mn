export type Circle = { x: number; y: number; r: number };

/**
 * Packs circles into a w×h box: largest first, each at the first free spot on a spiral out from
 * the centre, then the group is centred. Deterministic, so the server and client render alike.
 * Returns the circles in the input order. ponytail: O(n²·steps), fine for a handful of bubbles.
 */
export function packCircles(radii: number[], w: number, h: number, gap = 4): Circle[] {
  const order = radii.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r || a.i - b.i);
  const placed: (Circle & { i: number })[] = [];
  const stretch = w / h;
  const free = (x: number, y: number, r: number) =>
    placed.every((p) => Math.hypot(p.x - x, p.y - y) >= p.r + r + gap);
  const inside = (x: number, y: number, r: number) =>
    Math.abs(x) + r <= w / 2 && Math.abs(y) + r <= h / 2;

  for (const { r, i } of order) {
    let spot: { x: number; y: number } | undefined;
    let loose: { x: number; y: number } | undefined;
    for (let t = 0; t < 4000 && !spot; t++) {
      const a = t * 0.3;
      const d = t * 0.15;
      const x = Math.cos(a) * d * stretch;
      const y = Math.sin(a) * d;
      if (!free(x, y, r)) continue;
      loose ??= { x, y };
      if (inside(x, y, r)) spot = { x, y };
    }
    const at = spot ?? loose ?? { x: 0, y: 0 };
    placed.push({ ...at, r, i });
  }

  const minX = Math.min(...placed.map((p) => p.x - p.r));
  const maxX = Math.max(...placed.map((p) => p.x + p.r));
  const minY = Math.min(...placed.map((p) => p.y - p.r));
  const maxY = Math.max(...placed.map((p) => p.y + p.r));
  const dx = w / 2 - (minX + maxX) / 2;
  const dy = h / 2 - (minY + maxY) / 2;
  return placed.sort((a, b) => a.i - b.i).map((p) => ({ x: p.x + dx, y: p.y + dy, r: p.r }));
}
