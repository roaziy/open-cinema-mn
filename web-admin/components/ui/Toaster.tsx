'use client';

import { useTheme } from 'next-themes';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

/**
 * The one toast layer, for news that outlives the thing that caused it: a drawer that closed after
 * saving, a page left after a delete. Errors next to a form stay in the form.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-right"
      style={
        {
          fontFamily: 'inherit',
          '--normal-bg': 'var(--raised)',
          '--normal-text': 'var(--ink)',
          '--normal-border': 'var(--hairline)',
          '--border-radius': '14px',
        } as CSSProperties
      }
    />
  );
}
