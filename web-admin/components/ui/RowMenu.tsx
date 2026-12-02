'use client';

import { type ReactNode, useState } from 'react';
import { IconMore } from '@/components/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';
import { Button } from '@/components/ui/Button';
import { Confirm } from '@/components/ui/Confirm';

export type MenuAction = {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** A second muted line: why the item is disabled. */
  reason?: string;
  /** Ask first; the item only runs `onSelect` after the red button. */
  confirm?: { title: string; description: ReactNode; action: string };
};

/**
 * One "more" button that opens a menu of actions. Destructive items sit after a separator and
 * can ask for confirmation. Used for row actions and for the foot of an editor.
 */
export function RowMenu({
  label,
  actions,
  disabled,
  className = 'size-8 px-0',
}: {
  /** Names the button for screen readers, e.g. "Жанр: Драма · үйлдлүүд". */
  label: string;
  actions: MenuAction[];
  disabled?: boolean;
  /** The trigger's size; the default is a 32px square, editors use `size-10`. */
  className?: string;
}) {
  const [asking, setAsking] = useState<MenuAction | null>(null);
  const normal = actions.filter((a) => !a.destructive);
  const danger = actions.filter((a) => a.destructive);

  function item(a: MenuAction) {
    return (
      <DropdownMenuItem
        key={a.label}
        variant={a.destructive ? 'destructive' : 'default'}
        disabled={a.disabled}
        className="rounded-tile px-2.5 py-2 text-[13px]"
        onSelect={() => (a.confirm ? setAsking(a) : a.onSelect())}
      >
        <span className="flex flex-col">
          {a.label}
          {a.disabled && a.reason && (
            <span className="text-xs font-normal text-muted">{a.reason}</span>
          )}
        </span>
      </DropdownMenuItem>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={className}
            aria-label={label}
            disabled={disabled}
          >
            <IconMore size={16} aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-44 rounded-card border-hairline bg-raised p-1"
        >
          {normal.map(item)}
          {normal.length > 0 && danger.length > 0 && <DropdownMenuSeparator />}
          {danger.map(item)}
        </DropdownMenuContent>
      </DropdownMenu>
      {asking?.confirm && (
        <Confirm
          open
          onOpenChange={(o) => {
            if (!o) setAsking(null);
          }}
          title={asking.confirm.title}
          description={asking.confirm.description}
          action={asking.confirm.action}
          onConfirm={asking.onSelect}
        />
      )}
    </>
  );
}
