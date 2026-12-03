import type { Metadata, Viewport } from 'next';
import { Onest } from 'next/font/google';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { Toaster } from '@/components/ui/Toaster';
import { APP_NAME } from '@/lib/env';
import { gilroyCss } from '@/lib/fonts';
import './globals.css';

const onest = Onest({
  subsets: ['latin', 'cyrillic'],
  weight: ['400', '500', '600'],
  variable: '--font-onest',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · Удирдлага`, template: `%s · ${APP_NAME}` },
  description: 'Кино театрын удирдлага ба билет шалгалт',
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'black-translucent' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F5F7' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0B0D' },
  ],
  colorScheme: 'light dark',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const gilroy = gilroyCss();
  return (
    // next-themes sets the theme class before React hydrates, so the attributes differ on purpose.
    <html lang="mn" className={onest.variable} suppressHydrationWarning>
      <head>
        {gilroy && (
          // biome-ignore lint/security/noDangerouslySetInnerHtml: @font-face rules built from a fixed file list in lib/fonts.ts
          <style dangerouslySetInnerHTML={{ __html: gilroy }} />
        )}
      </head>
      <body className="min-h-dvh antialiased">
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
