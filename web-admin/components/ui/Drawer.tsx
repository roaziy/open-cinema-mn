'use client';

import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { IconClose } from '@/components/icons';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/shadcn/sheet';

/** Where focus goes when content appears: the control that asks for it, else the title. */
function focusStart(panel: HTMLElement | null) {
  const target =
    panel?.querySelector<HTMLElement>('[data-step-focus]') ??
    panel?.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ??
    panel?.querySelector<HTMLElement>('[data-slot=sheet-title]');
  target?.focus();
}

/** Right-hand sheet over a dimmed page. Esc closes, focus stays inside, focus returns on close. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  step,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Changes when the content swaps to another step: focus then moves into the new step. */
  step?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // While the sheet slides out, keep showing what it held instead of the parent's reset state.
  const shown = useRef({ title, subtitle, children, footer });
  useLayoutEffect(() => {
    if (open) shown.current = { title, subtitle, children, footer };
  });
  const s = open ? { title, subtitle, children, footer } : shown.current;
  // The element that had focus before the drawer opened gets it back when it closes.
  const opener = useRef<HTMLElement | null>(null);

  const firstStep = useRef(step);
  useEffect(() => {
    if (!open || step === firstStep.current) return;
    firstStep.current = step;
    focusStart(panel.current);
  }, [open, step]);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        ref={panel}
        side="right"
        showCloseButton={false}
        // No subtitle, no description: tell Radix so instead of pointing at nothing.
        {...(s.subtitle ? {} : { 'aria-describedby': undefined })}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          opener.current = document.activeElement as HTMLElement | null;
          firstStep.current = step;
          focusStart(panel.current);
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
        className="highlight w-full gap-0 border-hairline bg-surface p-0 sm:max-w-[460px]"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 border-b border-hairline px-5 py-4">
          <div className="min-w-0">
            <SheetTitle
              tabIndex={-1}
              className="truncate text-lg font-semibold text-ink outline-none"
            >
              {s.title}
            </SheetTitle>
            {s.subtitle && (
              <SheetDescription className="mt-0.5 truncate text-[13px] text-muted">
                {s.subtitle}
              </SheetDescription>
            )}
          </div>
          <SheetClose
            aria-label="Хаах"
            className="-mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-card text-muted transition-colors outline-none hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <IconClose size={18} />
          </SheetClose>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{s.children}</div>
        {s.footer && (
          <SheetFooter className="mt-0 flex-row items-center justify-end gap-2 border-t border-hairline bg-raised/60 px-5 py-3">
            {s.footer}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
