import { usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { updateUser, useAuth } from '@/lib/auth';
import { needsEmail } from '@/lib/member';
import { pushEmailRequired, settleEmailRequired } from '@/lib/purchase-flow';
import { useMe } from '@/lib/queries';

/**
 * Renders nothing. A signed-in customer without a verified email is sent to the full-screen
 * `/email-required` modal, on app start or when the login modal is cancelled mid-way. It never opens over the login
 * modal (which has its own email step) or over itself.
 */
export function EmailGate() {
  const router = useRouter();
  const pathname = usePathname();
  const navReady = !!useRootNavigationState()?.key;
  const { ready, user } = useAuth();
  const customer = ready && user?.role === 'customer';
  const missing = needsEmail(user);

  // The stored profile can be older than the server's: re-read it once per sign-in.
  const me = useMe(customer);
  useEffect(() => {
    if (!me.data || !user || me.data.id !== user.id) return;
    if (JSON.stringify(me.data) !== JSON.stringify(user)) void updateUser(me.data);
  }, [me.data, user]);

  // The one place that opens /email-required (checkout does it only for a 403, via the same guard).
  useEffect(() => {
    if (pathname === '/email-required' || !missing) settleEmailRequired();
    else pushEmailRequired(() => router.push('/email-required'), { navReady, missing, pathname });
  }, [navReady, missing, pathname, router]);

  return null;
}
