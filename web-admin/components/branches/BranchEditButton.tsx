'use client';

import { useState } from 'react';
import { IconPen } from '@/components/icons';
import { Button } from '@/components/ui/Button';
import type { Branch } from '@/lib/shared';
import { BranchDrawer } from './BranchDrawer';

export function BranchEditButton({ branch }: { branch: Branch }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <IconPen size={16} aria-hidden />
        Засах
      </Button>
      <BranchDrawer branch={branch} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
