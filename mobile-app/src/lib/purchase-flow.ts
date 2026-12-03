// Pure decisions of the sign-in-during-purchase flow, kept out of the screens so tests can pin them.

export type LoginExit = 'close' | 'checkout' | 'seats-empty' | 'seats';

/** Where the login modal goes once sign-in (and the email step, if any) is done. */
export function afterLogin(a: {
  showtimeId?: string;
  next?: string;
  heldCount: number;
  lostCount: number;
}): LoginExit {
  if (!a.showtimeId) return 'close';
  if (a.next === 'checkout') {
    if (a.heldCount === 0) return 'seats-empty';
    if (a.lostCount === 0) return 'checkout';
  }
  return 'seats';
}

/** After a code is accepted: stay in the modal for the email step, or finish. */
export function afterCode(a: { needsEmail: boolean }): 'email' | 'finish' {
  return a.needsEmail ? 'email' : 'finish';
}

/** Seats the guest had that the account does not hold after the hand-over. */
export function lostSeats(before: readonly string[], after: readonly string[]): string[] {
  const kept = new Set(after);
  return before.filter((id) => !kept.has(id));
}

type GateCtx = { navReady: boolean; missing: boolean; pathname: string; pending: boolean };

/** The root gate may open /email-required: never over the login modal, over itself, or twice. */
export function shouldPushEmailRequired(c: GateCtx): boolean {
  if (!c.navReady || !c.missing || c.pending) return false;
  return c.pathname !== '/login' && c.pathname !== '/email-required';
}

/** /email-required closes itself whenever it is the front screen and nothing is missing any more. */
export function shouldCloseEmailRequired(c: {
  missing: boolean;
  focused: boolean;
  canDismiss: boolean;
}): boolean {
  return !c.missing && c.focused && c.canDismiss;
}

let pending = false;

/** Push once: later calls are ignored until the screen shows up or the need goes away. */
export function pushEmailRequired(push: () => void, c: Omit<GateCtx, 'pending'>): boolean {
  if (!shouldPushEmailRequired({ ...c, pending })) return false;
  pending = true;
  push();
  return true;
}

/** Call when /email-required is on screen or no email is missing any more. */
export function settleEmailRequired(): void {
  pending = false;
}
