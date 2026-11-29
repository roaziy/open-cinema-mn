'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef, useState } from 'react';
import { HUES, type HueKey } from '@/lib/hues';

type Box = { x: number; y: number; w: number; h: number };

/**
 * Branch filter as links: `?branch=` is the state. The selected fill slides to the clicked
 * branch straight away, before the server answers.
 */
export function BranchPills({
  branches,
  active,
  base,
  extra = '',
}: {
  branches: { id: string; name: string; hue: HueKey }[];
  active: string | undefined;
  base: string;
  extra?: string;
}) {
  const [picked, setPicked] = useState(active ?? '');
  const [confirmed, setConfirmed] = useState(active);
  if (confirmed !== active) {
    setConfirmed(active);
    setPicked(active ?? '');
  }

  const nav = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const moved = useRef(false);

  useLayoutEffect(() => {
    const measure = () => {
      const el = nav.current?.querySelector<HTMLElement>(`[data-id="${picked}"]`);
      if (el) setBox({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, [picked]);

  const href = (id?: string) => {
    const p = new URLSearchParams(extra);
    if (id) p.set('branch', id);
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const pill = (id: string) => {
    const on = picked === id;
    return `focus-ring relative z-10 inline-flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors duration-100 ${
      on
        ? `text-ink ${box ? 'border-transparent' : 'border-ink/20 bg-fill'}`
        : 'border-hairline text-muted hover:border-ink/15 hover:text-ink'
    }`;
  };
  const go = (id: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    moved.current = true;
    setPicked(id);
  };

  return (
    <nav ref={nav} aria-label="Салбар" className="relative flex flex-wrap gap-2">
      {box && (
        <span
          aria-hidden
          className={`absolute top-0 left-0 rounded-full border border-ink/20 bg-fill ${
            moved.current
              ? 'transition-[translate,width,height] duration-90 ease-out motion-reduce:transition-none'
              : ''
          }`}
          style={{ translate: `${box.x}px ${box.y}px`, width: box.w, height: box.h }}
        />
      )}
      <Link
        href={href()}
        data-id=""
        onClick={go('')}
        aria-current={!active ? 'page' : undefined}
        className={pill('')}
      >
        Бүх салбар
      </Link>
      {branches.map((b) => (
        <Link
          key={b.id}
          href={href(b.id)}
          data-id={b.id}
          onClick={go(b.id)}
          aria-current={active === b.id ? 'page' : undefined}
          className={pill(b.id)}
        >
          <span aria-hidden className="size-2 rounded-full" style={{ background: HUES[b.hue] }} />
          {b.name}
        </Link>
      ))}
    </nav>
  );
}
