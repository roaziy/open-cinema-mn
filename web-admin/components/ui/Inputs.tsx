import type { ComponentProps, ReactNode } from 'react';
import {
  Select as Root,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/shadcn/select';
import { Textarea } from '@/components/shadcn/textarea';
import { cn } from '@/lib/utils';
import { FieldLabel, inputClass, TextInput, triggerClass } from './Field';

export { DatePicker, TimePicker } from './Pickers';
export { TextInput };

export function Labeled({
  label,
  htmlFor,
  hint,
  error,
  counter,
  children,
  className = '',
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  /** Shown in place of the hint while the value is wrong. */
  error?: string;
  /** A live count ("12/160"), right-aligned on the hint line. */
  counter?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : (
        (hint || counter) && (
          <p className="mt-1.5 flex gap-3 text-xs text-muted">
            <span>{hint}</span>
            {counter && <span className="ml-auto shrink-0 tabular-nums">{counter}</span>}
          </p>
        )
      )}
    </div>
  );
}

export function TextArea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <Textarea
      className={cn(inputClass, 'h-auto min-h-24 resize-y py-2.5 leading-relaxed', className)}
      {...props}
    />
  );
}

/** A list picker in the field box. `focusFirst` makes a drawer open with focus on it. */
export function Select<T extends string>({
  id,
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  name,
  focusFirst,
  className,
}: {
  id?: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode }[];
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  focusFirst?: boolean;
  className?: string;
}) {
  return (
    <Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      disabled={disabled}
      name={name}
    >
      <SelectTrigger
        id={id}
        data-autofocus={focusFirst || undefined}
        className={cn(triggerClass, 'data-[size=default]:h-11', className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        sideOffset={6}
        className="max-h-72 rounded-card border-hairline bg-raised shadow-lg"
      >
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            className="rounded-tile py-2 pl-2.5 text-[14px] text-body focus:text-ink data-[state=checked]:font-medium data-[state=checked]:text-ink"
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Root>
  );
}
