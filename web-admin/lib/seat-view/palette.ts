/** Mix a #rrggbb colour toward white by `amount` (0..1). */
function lift(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (shift: number) => {
    const v = (n >> shift) & 255;
    return Math.round(v + (255 - v) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** Mix two #rrggbb colours: `amount` 0 is `a`, 1 is `b`. */
function mix(a: string, b: string, amount: number): string {
  const na = Number.parseInt(a.slice(1), 16);
  const nb = Number.parseInt(b.slice(1), 16);
  const ch = (shift: number) => {
    const va = (na >> shift) & 255;
    const vb = (nb >> shift) & 255;
    return Math.round(va + (vb - va) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

// The mobile app's dark tokens (colors.canvas/fill/action/muted, hues.indigo): the 3D canvas is
// always a dark cinema, whatever theme the admin is in.
const CANVAS = '#0B0B0D';
const FILL = '#26262B';
const ACTION = '#2B7FFF';
const MUTED = '#98989F';
const INDIGO = '#5B6CFF';

/** The same keys as the mobile app's seat-view palette. */
export const palette = {
  canvas: CANVAS,
  floor: '#2B2B32',
  seat: FILL,
  seatPremium: mix(FILL, INDIGO, 0.4),
  seatTaken: '#101012',
  seatFabric: '#56121A',
  seatFabricPremium: '#26285E',
  seatFabricTaken: '#1E1214',
  seatShell: '#17171C',
  chosen: ACTION,
  ambient: MUTED,
  fill: FILL,
  diagramFloor: FILL,
  diagramSeat: lift(FILL, 0.08),
} as const;
