import type { ComponentProps } from 'react';
import { buttonVariants, Button as UiButton } from '@/components/shadcn/button';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'sm';

const SHADCN = {
  primary: 'default',
  secondary: 'secondary',
  ghost: 'ghost',
  danger: 'destructive',
} as const;

/** The admin's sizes and the soft red on top of shadcn's button. */
function house(variant: Variant, size: Size) {
  return cn(
    'rounded-card font-semibold',
    size === 'md' ? 'h-10 px-4' : 'h-8 px-3 text-[13px]',
    variant === 'ghost' && 'text-body',
    variant === 'danger' &&
      'bg-hue-red/15 text-danger hover:bg-hue-red/25 dark:bg-hue-red/15 dark:hover:bg-hue-red/25',
  );
}

/** Button looks for links and other elements that act as buttons. */
export function buttonClass(variant: Variant = 'secondary', size: Size = 'md'): string {
  return cn(
    buttonVariants({ variant: SHADCN[variant], size: size === 'md' ? 'default' : 'sm' }),
    house(variant, size),
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: { variant?: Variant; size?: Size } & Omit<ComponentProps<'button'>, 'size'>) {
  return (
    <UiButton
      type={type}
      variant={SHADCN[variant]}
      size={size === 'md' ? 'default' : 'sm'}
      className={cn(house(variant, size), className)}
      {...rest}
    />
  );
}
