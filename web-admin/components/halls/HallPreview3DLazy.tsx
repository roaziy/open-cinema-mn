'use client';

import dynamic from 'next/dynamic';
import { Component, type ComponentProps, type ReactNode } from 'react';

const Skeleton = () => (
  <div aria-hidden className="size-full motion-safe:animate-pulse bg-fill/40" />
);

// three.js is only downloaded on the hall editor, and only in the browser.
const HallPreview3D = dynamic(() => import('./HallPreview3D'), {
  ssr: false,
  loading: Skeleton,
});

/** A browser without WebGL must not take the whole editor down with it. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="grid size-full place-items-center text-[13px] text-muted">
        3D харагдац ачаалж чадсангүй.
      </div>
    ) : (
      this.props.children
    );
  }
}

export function HallPreview(props: ComponentProps<typeof HallPreview3D>) {
  return (
    <Boundary>
      <HallPreview3D {...props} />
    </Boundary>
  );
}

export type { PreviewMode, PreviewSeat } from './HallPreview3D';
