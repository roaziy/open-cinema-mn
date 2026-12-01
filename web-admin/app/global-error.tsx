'use client';

import { CrashNotice } from '@/components/guest/CrashNotice';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import './globals.css';

/** The root layout itself threw: this replaces it, so it brings its own document and theme. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="mn" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <title>Алдаа гарлаа</title>
        <ThemeProvider>
          <CrashNotice {...props} />
        </ThemeProvider>
      </body>
    </html>
  );
}
