import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Knows the house radius tokens, so `rounded-card` replaces shadcn's `rounded-md`. */
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ['rail', 'panel', 'card', 'tile'] } },
});

/** shadcn's class joiner: later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
