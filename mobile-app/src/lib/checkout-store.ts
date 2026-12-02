export type Contact = { name: string; phone: string; email: string };

// In-memory only: the last contact typed in checkout, offered again on the next checkout and to
// the login modal's email step.
let lastContact: Contact | null = null;

export function setContact(contact: Contact) {
  lastContact = contact;
}

export function getContact(): Contact | null {
  return lastContact;
}

// One order attempt per (showtime, set of holds). Re-entering checkout with the same holds
// reuses the key, so the server replays the booking it already made instead of refusing holds
// that are already inside it.
type Attempt = { key: string; bookingId: string | null };
const attempts = new Map<string, Attempt>();

export function attemptSignature(showtimeId: string, holdIds: readonly string[]): string {
  return `${showtimeId}:${[...holdIds].sort().join(',')}`;
}

/** The attempt for these holds; created with `makeKey()` the first time. */
export function getAttempt(signature: string, makeKey: () => string): Attempt {
  let a = attempts.get(signature);
  if (!a) {
    a = { key: makeKey(), bookingId: null };
    attempts.set(signature, a);
  }
  return a;
}

export function setAttemptBooking(signature: string, bookingId: string) {
  const a = attempts.get(signature);
  if (a) a.bookingId = bookingId;
}

/** Forget the attempts of a cancelled order (also those keyed by hold ids): the next order gets a fresh key. */
export function clearAttempts(showtimeId: string, bookingId: string) {
  for (const [sig, a] of attempts) {
    if (a.bookingId === bookingId || sig.startsWith(`${showtimeId}:`)) attempts.delete(sig);
  }
}
