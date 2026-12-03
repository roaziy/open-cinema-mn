'use client';

import { CrashNotice } from '@/components/guest/CrashNotice';

export default function RootError(props: { error: unknown; retry: () => void }) {
  return <CrashNotice {...props} />;
}
