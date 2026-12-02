'use client';

import type { ReactElement, ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/shadcn/alert-dialog';

/** Asks before something that cannot be undone. `children` is the button that asks. */
export function Confirm({
  title,
  description,
  action,
  onConfirm,
  children,
  open,
  onOpenChange,
}: {
  title: string;
  description: ReactNode;
  /** The red button's words: what happens, e.g. "Тийм, устга". */
  action: string;
  onConfirm: () => void;
  /** The button that asks. Leave it out and drive the dialog with `open` (e.g. from a menu item). */
  children?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {children && <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>}
      <AlertDialogContent className="highlight gap-5 rounded-panel border-hairline bg-surface sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-[17px] text-ink">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-[14px] leading-relaxed text-body">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-10 rounded-card border-hairline font-semibold shadow-none">
            Болих
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={onConfirm}
            className="h-10 rounded-card font-semibold"
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
