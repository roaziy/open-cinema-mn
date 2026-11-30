'use client';

import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { mn } from 'react-day-picker/locale';
import { flushSync } from 'react-dom';
import { IconCalendar, IconClock } from '@/components/icons';
import { Button } from '@/components/shadcn/button';
import { Calendar } from '@/components/shadcn/calendar';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/shadcn/popover';
import { useIsMobile } from '@/hooks/use-mobile';
import { parseTime, todayUb, weekdayMn } from '@/lib/format';
import { dotDate } from '@/lib/shared';
import { cn } from '@/lib/utils';
import { inputClass, triggerClass } from './Field';

const toDate = (v: string) => {
  const [y, m, d] = v.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};
const toValue = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Monday-first Mongolian month grid, shared by both pickers. */
const MN_CALENDAR = {
  locale: mn,
  weekStartsOn: 1,
  formatters: { formatCaption: (d: Date) => `${d.getFullYear()} оны ${d.getMonth() + 1}-р сар` },
  className: '[--cell-size:--spacing(9)]',
} as const;

/** A YYYY-MM-DD date in the field box, picked on the Mongolian calendar. */
export function DatePicker({
  id,
  value,
  onChange,
  disabled,
  placeholder = 'Огноо сонгох',
  className,
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}) {
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const current = value;
  const selected = current ? toDate(current) : undefined;
  const today = todayUb();
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <Button
          id={id}
          variant="outline"
          aria-label={ariaLabel}
          aria-labelledby={labelledBy}
          // The label names the button; the chosen date is read after it.
          aria-describedby={current ? valueId : undefined}
          className={cn(triggerClass, 'px-3.5', !current && 'text-muted/70', className)}
        >
          <span id={valueId} className="truncate">
            {current ? (
              <>
                <span className="tabular-nums">{dotDate(current)}</span>
                <span className="ml-1.5 text-muted">{weekdayMn(current)}</span>
              </>
            ) : (
              placeholder
            )}
          </span>
          <IconCalendar className="size-4 text-muted" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto rounded-card border-hairline p-0 shadow-lg">
        <Calendar
          mode="single"
          required
          {...MN_CALENDAR}
          today={toDate(today)}
          selected={selected}
          defaultMonth={selected}
          onSelect={(d) => d && pick(toValue(d))}
        />
        <div className="border-t border-hairline p-2">
          <Button
            variant="ghost"
            disabled={current === today}
            onClick={() => pick(today)}
            className="h-9 w-full text-sm text-ink hover:bg-fill"
          >
            Өнөөдөр
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export type RangePreset = { label: string; from: string; to: string };

/**
 * A from–to range of YYYY-MM-DD days in one box: the first click on the calendar starts the
 * range, the second ends it and applies. Presets apply in one click.
 */
export function DateRangePicker({
  from,
  to,
  onChange,
  presets = [],
  max,
  className,
  'aria-label': ariaLabel,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  presets?: RangePreset[];
  /** Last day that can be picked. */
  max?: string;
  className?: string;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  // The first end of a new range, until the second click.
  const [start, setStart] = useState<Date | null>(null);
  const twoMonths = !useIsMobile();
  const end = toDate(to);
  const apply = (f: string, t: string) => {
    setOpen(false);
    onChange(f, t);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setStart(null);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={ariaLabel}
          className={cn(triggerClass, 'px-3.5', className)}
        >
          <span className="truncate tabular-nums">
            {dotDate(from)} – {dotDate(to)}
          </span>
          <IconCalendar className="size-4 text-muted" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex w-auto flex-col rounded-card border-hairline p-0 shadow-lg sm:flex-row"
      >
        {presets.length > 0 && (
          <div className="flex gap-1 border-b border-hairline p-2 sm:w-40 sm:flex-col sm:border-r sm:border-b-0">
            {presets.map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                onClick={() => apply(p.from, p.to)}
                className={cn(
                  'h-8 justify-start px-2.5 text-sm font-normal text-body hover:bg-fill hover:text-ink',
                  p.from === from && p.to === to && 'bg-fill font-medium text-ink',
                )}
              >
                {p.label}
              </Button>
            ))}
          </div>
        )}
        <div>
          <Calendar
            {...MN_CALENDAR}
            mode="range"
            today={toDate(todayUb())}
            numberOfMonths={twoMonths ? 2 : 1}
            // The range's last month sits on the right.
            defaultMonth={new Date(end.getFullYear(), end.getMonth() - (twoMonths ? 1 : 0), 1)}
            disabled={max ? { after: toDate(max) } : undefined}
            selected={start ? { from: start, to: undefined } : { from: toDate(from), to: end }}
            onSelect={(_, day) => {
              if (!start) return setStart(day);
              const [a, b] = day < start ? [day, start] : [start, day];
              apply(toValue(a), toValue(b));
            }}
          />
          <p aria-live="polite" className="border-t border-hairline px-3 py-2 text-xs text-muted">
            {start ? 'Дуусах өдрөө сонгоно уу' : 'Эхлэх өдрөө сонгоно уу'}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));

/**
 * A 24-hour "HH:mm" time: type it ("1830", "18:30"), or pick the hour and the minute from the
 * lists that open on click or ArrowDown. Minutes go in `step`s; typed ones snap to it.
 */
export function TimePicker({
  id,
  value,
  onChange,
  disabled,
  step = 5,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  step?: number;
  className?: string;
}) {
  const listId = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Closed by a click elsewhere: focus stays where that click put it.
  const outside = useRef(false);
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  const [open, setOpen] = useState(false);
  const [toList, setToList] = useState(false);
  if (seen !== value) {
    setSeen(value);
    setText(value);
  }
  const [hh = '', mm = ''] = value.split(':');
  const minutes = Array.from({ length: 60 / step }, (_, i) => String(i * step).padStart(2, '0'));

  const commit = () => {
    const t = parseTime(text, step);
    if (t && t !== value) onChange(t);
    else setText(value);
  };

  const pickedOption = () => list.current?.querySelector<HTMLElement>('[aria-selected=true]');

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (open) {
        commit();
        setOpen(false);
        return;
      }
      // Enter in a closed field saves the form, as it did with the native time input.
      const form = e.currentTarget.form;
      flushSync(commit);
      form?.requestSubmit();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (open) pickedOption()?.focus();
      else {
        setToList(true);
        setOpen(true);
      }
    }
  };

  // The picked hour and minute sit in the middle of their columns when the lists open.
  const centre = () => {
    for (const el of list.current?.querySelectorAll<HTMLElement>('[aria-selected=true]') ?? []) {
      const col = el.parentElement;
      if (col) col.scrollTop = el.offsetTop - (col.clientHeight - el.clientHeight) / 2;
    }
  };

  // Up and down walk a column; the column scrolls with the focus.
  const walk = (e: KeyboardEvent<HTMLDivElement>) => {
    const btn = e.target as HTMLElement;
    const next =
      e.key === 'ArrowDown'
        ? btn.nextElementSibling
        : e.key === 'ArrowUp'
          ? btn.previousElementSibling
          : null;
    if (next instanceof HTMLElement) {
      e.preventDefault();
      next.focus();
    }
  };

  const column = (label: string, items: string[], picked: string, pick: (v: string) => void) => (
    <div
      role="listbox"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={walk}
      className="relative flex max-h-60 w-14 flex-col gap-0.5 overflow-y-auto overscroll-contain p-1 [scrollbar-width:none]"
    >
      {items.map((v) => (
        <button
          key={v}
          type="button"
          role="option"
          aria-selected={v === picked}
          onClick={() => pick(v)}
          className="h-8 shrink-0 rounded-tile text-[14px] text-body tabular-nums outline-none hover:bg-fill hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/60 aria-selected:bg-primary aria-selected:font-medium aria-selected:text-primary-foreground"
        >
          {v}
        </button>
      ))}
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={anchor} className={cn('relative', className)}>
          <input
            id={id}
            value={text}
            disabled={disabled}
            inputMode="numeric"
            autoComplete="off"
            placeholder="ЧЧ:ММ"
            maxLength={5}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-haspopup="listbox"
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={onKey}
            onClick={() => {
              setToList(false);
              setOpen(true);
            }}
            className={cn(
              inputClass,
              'w-full min-w-0 border bg-raised pr-10 tabular-nums outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
            )}
          />
          <IconClock
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        id={listId}
        align="end"
        className="flex w-auto gap-1 rounded-card border-hairline p-1 shadow-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          centre();
          if (toList) pickedOption()?.focus();
        }}
        // Esc or a pick brings focus back to the field; a click elsewhere leaves it there.
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (!outside.current) anchor.current?.querySelector('input')?.focus();
          outside.current = false;
        }}
        // A click back in the field keeps the lists open; the field is where typing goes.
        onInteractOutside={(e) => {
          if (anchor.current?.contains(e.target as Node)) e.preventDefault();
          else outside.current = true;
        }}
      >
        <div ref={list} className="flex gap-1">
          {column('Цаг', HOURS, hh, (h) => onChange(`${h}:${mm || '00'}`))}
          <span aria-hidden className="w-px self-stretch bg-hairline" />
          {column('Минут', minutes, mm, (m) => {
            onChange(`${hh || '00'}:${m}`);
            setOpen(false);
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
