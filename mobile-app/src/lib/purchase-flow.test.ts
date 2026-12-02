import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  afterCode,
  afterLogin,
  lostSeats,
  pushEmailRequired,
  settleEmailRequired,
  shouldCloseEmailRequired,
} from './purchase-flow';

describe('phone sign-in mid-purchase', () => {
  it('stays in the modal for the email step, then ends at checkout with the seats', () => {
    expect(afterCode({ needsEmail: true })).toBe('email');
    expect(afterCode({ needsEmail: false })).toBe('finish');
    expect(afterLogin({ showtimeId: 's1', next: 'checkout', heldCount: 2, lostCount: 0 })).toBe(
      'checkout',
    );
  });

  it('goes back to the map when seats vanished', () => {
    expect(afterLogin({ showtimeId: 's1', next: 'checkout', heldCount: 0, lostCount: 2 })).toBe(
      'seats-empty',
    );
    expect(afterLogin({ showtimeId: 's1', next: 'checkout', heldCount: 1, lostCount: 1 })).toBe(
      'seats',
    );
    expect(afterLogin({ heldCount: 0, lostCount: 0 })).toBe('close');
  });

  it('counts a seat as lost only when the account no longer holds it', () => {
    expect(lostSeats(['a', 'b'], ['b', 'a'])).toEqual([]);
    expect(lostSeats(['a', 'b'], ['b'])).toEqual(['a']);
  });
});

describe('email gate', () => {
  const base = { navReady: true, missing: true, pathname: '/showtime/s1' };
  beforeEach(() => settleEmailRequired());

  it('cannot be pushed twice', () => {
    const push = vi.fn();
    expect(pushEmailRequired(push, base)).toBe(true);
    expect(pushEmailRequired(push, base)).toBe(false); // e.g. checkout's 403 right after the gate
    expect(push).toHaveBeenCalledTimes(1);
    settleEmailRequired();
    expect(pushEmailRequired(push, base)).toBe(true);
  });

  it('never pushes over the login modal or itself', () => {
    const push = vi.fn();
    expect(pushEmailRequired(push, { ...base, pathname: '/login' })).toBe(false);
    expect(pushEmailRequired(push, { ...base, pathname: '/email-required' })).toBe(false);
    expect(pushEmailRequired(push, { ...base, missing: false })).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });

  it('stays dismissible: closes when focused and nothing is missing', () => {
    const c = { missing: false, focused: true, canDismiss: true };
    expect(shouldCloseEmailRequired(c)).toBe(true);
    // a buried second copy closes the moment it becomes the front screen
    expect(shouldCloseEmailRequired({ ...c, focused: false })).toBe(false);
    expect(shouldCloseEmailRequired({ ...c, missing: true })).toBe(false);
  });
});
