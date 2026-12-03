import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconHall, IconLock } from '@/components/icons';
import { HallName } from '@/components/ui/BrandLogos';
import { Photo } from '@/components/ui/Photo';
import { count } from '@/lib/format';
import type { AdminHall } from '@/lib/shared';

/** A hall as a photo card linking to its editor; `footer` adds actions under it (outside the link). */
export function HallCard({
  hall,
  faded = false,
  footer,
}: {
  hall: AdminHall;
  /** A retired hall: the photo goes grey. */
  faded?: boolean;
  footer?: ReactNode;
}) {
  return (
    <div className="highlight group overflow-hidden rounded-panel border border-hairline bg-raised transition-colors hover:border-ink/15">
      <Link href={`/admin/halls/${hall.id}`} className="focus-ring block rounded-panel">
        <div className="relative overflow-hidden border-b border-hairline">
          <Photo
            of={hall}
            icon={IconHall}
            className={`aspect-[16/10] w-full transition-transform duration-500 motion-safe:group-hover:scale-[1.03] ${faded ? 'opacity-60 grayscale' : ''}`}
          />
          {hall.locked && (
            <span
              title="Тасалбар олгогдсон, бүтэц түгжигдсэн"
              className="absolute top-2 left-2 inline-flex h-6 items-center gap-1.5 rounded-full bg-black/60 px-2.5 text-xs font-medium text-white backdrop-blur-sm"
            >
              <IconLock size={12} aria-hidden />
              Түгжээтэй
            </span>
          )}
        </div>
        <div className="space-y-0.5 p-3">
          <p className="truncate text-sm font-medium text-ink">
            <HallName name={hall.name} />
          </p>
          <p className="flex justify-between gap-2 text-xs text-muted tabular-nums">
            <span>{count(hall.seatCount)} суудал</span>
            <span>
              Дэлгэц {hall.screen_width_m}×{hall.screen_height_m} м
            </span>
          </p>
        </div>
      </Link>
      {footer && <div className="border-t border-hairline px-3 py-2.5">{footer}</div>}
    </div>
  );
}
