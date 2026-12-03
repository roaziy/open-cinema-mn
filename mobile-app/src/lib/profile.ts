import { type PublicUser, PublicUserSchema } from '@/shared';
import { api } from './api';
import { updateUser } from './auth';
import { queryClient, queryKeys } from './queries';

/**
 * Local profile and the cached `/me` move together: EmailGate copies `/me` over the profile, so a
 * stale copy would undo this change (it flipped a just-verified email back and reopened the gate).
 */
async function saveProfile(user: PublicUser): Promise<void> {
  queryClient.setQueryData(queryKeys.me, user);
  await updateUser(user);
}

export async function requestEmailCode(email: string): Promise<void> {
  await api<void>('/me/email', { method: 'POST', json: { email } });
}

/** Verifying stores the address on the account; the local profile is updated to match. */
export async function verifyEmailCode(code: string): Promise<void> {
  const user = PublicUserSchema.parse(
    await api('/me/email/verify', { method: 'POST', json: { code } }),
  );
  await saveProfile(user);
}

/** Save the display name; the local profile is updated to match. */
export async function saveName(name: string): Promise<void> {
  const user = PublicUserSchema.parse(await api('/me', { method: 'PATCH', json: { name } }));
  await saveProfile(user);
}
