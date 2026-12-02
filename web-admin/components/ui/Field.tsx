import type { ComponentProps } from 'react';
import { Input } from '@/components/shadcn/input';
import { Label } from '@/components/shadcn/label';
import { cn } from '@/lib/utils';

/** The admin's field box on top of shadcn's: 44px tall, card radius, raised fill. */
export const inputClass =
  'h-11 rounded-card border-hairline bg-raised px-3.5 text-[15px] text-ink shadow-none [appearance:textfield] placeholder:text-muted/70 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none hover:border-ink/15 md:text-[15px] dark:bg-raised';

/** The closed look shared by every picker (select, date, time): a field box with a chevron. */
export const triggerClass = cn(
  inputClass,
  'w-full justify-between gap-2 font-normal hover:bg-raised has-[>svg]:px-3.5 data-[placeholder]:text-muted/70 dark:hover:bg-raised',
);

export function TextInput({ className, ...props }: ComponentProps<'input'>) {
  return <Input className={cn(inputClass, className)} {...props} />;
}

export function FieldLabel(props: ComponentProps<typeof Label>) {
  return <Label {...props} className={cn('mb-1.5 text-[13px] text-body', props.className)} />;
}

export function Field({
  label,
  id,
  hint,
  ...input
}: { label: string; id: string; hint?: string } & ComponentProps<'input'>) {
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <TextInput id={id} name={id} {...input} />
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}
