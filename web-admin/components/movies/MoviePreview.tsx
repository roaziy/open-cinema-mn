import { Fragment } from 'react';
import { RatingBadge } from '@/components/ui/RatingBadge';
import { dotDate } from '@/lib/shared';
import { readableOn } from '@/lib/tone';
import type { Form } from './movieForm';

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}ц ${min % 60}м` : `${min}м`);

/**
 * The film's header as the app draws it (always dark, so this card is too): key art, the title
 * logo over its foot, rating · running time · release date, and the short blurb in three lines.
 */
export function MoviePreview({ f }: { f: Form }) {
  const art = f.backdropUrl || f.posterUrl;
  const minutes = Number(f.durationMin);
  const blurb = f.shortSynopsis.trim() || f.synopsis.trim();
  return (
    <aside aria-label="Урьдчилан харах" className="xl:sticky xl:top-5 xl:self-start">
      <div className="dark highlight overflow-hidden rounded-panel border border-hairline bg-canvas text-center">
        <div className="relative aspect-[4/5] bg-raised">
          {art && (
            // biome-ignore lint/performance/noImgElement: arbitrary storage host
            <img src={art} alt="" className="absolute inset-0 size-full object-cover" />
          )}
          <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-b from-transparent via-canvas/70 to-canvas" />
          <div className="absolute inset-x-8 bottom-1 flex h-24 items-end justify-center">
            {f.logoUrl ? (
              // biome-ignore lint/performance/noImgElement: arbitrary storage host
              <img
                src={f.logoUrl}
                alt={f.title}
                className="max-h-full max-w-full object-contain object-bottom"
              />
            ) : (
              <p className="text-2xl font-semibold leading-tight text-ink text-balance">
                {f.title || 'Киноны нэр'}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-3 px-5 pt-3 pb-5">
          <p className="flex items-center justify-center gap-2 text-[13px] font-medium text-body tabular-nums">
            {(
              [
                ['rating', f.ageRating && <RatingBadge rating={f.ageRating} />],
                ['length', minutes > 0 && hm(minutes)],
                ['date', f.releaseDate && dotDate(f.releaseDate)],
              ] as const
            )
              .filter(([, item]) => item)
              .map(([key, item], i) => (
                <Fragment key={key}>
                  {i > 0 && (
                    <span aria-hidden className="text-muted">
                      •
                    </span>
                  )}
                  {item}
                </Fragment>
              ))}
          </p>
          {blurb && <p className="line-clamp-3 text-[13px] leading-snug text-body">{blurb}</p>}
          <div
            className="flex items-center justify-between rounded-card px-3.5 py-2.5 text-left text-[13px] font-medium"
            style={{ background: f.tone, color: readableOn(f.tone) }}
          >
            <span>Тасалбарын зурвас</span>
            <span className="tabular-nums">{f.tone.toUpperCase()}</span>
          </div>
        </div>
      </div>
      <p className="mt-2 px-1 text-xs text-muted">
        Апп-ын киноны дэлгэцийн толгой. Өнгө нь суудлын дэлгэцийн гэрэл, тасалбарт хэрэглэгдэнэ.
      </p>
    </aside>
  );
}
