import { cn } from '@/lib/utils';

/** An on/off switch. There is no shadcn one in this project; blue when on, a grey track when off. */
export function Switch({
  checked,
  onCheckedChange,
  disabled,
  className,
  ...aria
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'focus-ring relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50',
        checked ? 'bg-action' : 'bg-ink/15',
        className,
      )}
      {...aria}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform',
          checked && 'translate-x-4',
        )}
      />
    </button>
  );
}
