/**
 * The id Next gives a server error (matches the server log line); null for errors thrown in the
 * browser, whose message the user does not need.
 */
export function errorDigest(error: unknown): string | null {
  return error instanceof Error && 'digest' in error && typeof error.digest === 'string'
    ? error.digest
    : null;
}
