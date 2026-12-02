'use client';

import { IconClose, IconPlus } from '@/components/icons';
import { type AdminGenre, MAX_MOVIE_GENRES } from '@/lib/shared';

const chip = 'inline-flex items-center gap-1 rounded-full py-1 pl-2.5 pr-1.5 text-[13px]';

/**
 * Picks a film's genres from the managed list. Order matters: the first chip is the main genre,
 * the only one app cards show. Hidden genres are not offered, but one already on the film stays
 * until it is removed.
 */
export function GenrePicker({
  id,
  genres,
  value,
  onChange,
}: {
  id: string;
  genres: AdminGenre[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const byId = new Map(genres.map((g) => [g.id, g]));
  const full = value.length >= MAX_MOVIE_GENRES;
  const offered = genres
    .filter((g) => !g.hidden && !value.includes(g.id))
    .sort((a, b) => a.nameMn.localeCompare(b.nameMn, 'mn'));

  return (
    <div id={id} className="space-y-3 rounded-card border border-hairline bg-raised p-3">
      {value.length === 0 ? (
        <p className="text-[13px] text-muted">Төрөл сонгоогүй байна.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((gid, i) => {
            const g = byId.get(gid);
            const name = g?.nameMn ?? 'Устсан төрөл';
            return (
              <li
                key={gid}
                className={`${chip} ${i === 0 ? 'bg-ink text-surface' : 'bg-fill text-ink'}`}
              >
                {i === 0 && <span className="text-[11px] font-semibold opacity-80">Үндсэн</span>}
                {i > 0 ? (
                  <button
                    type="button"
                    title="Үндсэн болгох"
                    onClick={() => onChange([gid, ...value.filter((x) => x !== gid)])}
                    className="focus-ring -ml-1 rounded-full px-1 hover:bg-ink/10"
                  >
                    {name}
                  </button>
                ) : (
                  <span>{name}</span>
                )}
                {g?.hidden && <span className="text-[11px] opacity-70">нуугдсан</span>}
                <button
                  type="button"
                  aria-label={`${name} хасах`}
                  onClick={() => onChange(value.filter((x) => x !== gid))}
                  className="focus-ring rounded-full p-0.5 opacity-70 hover:opacity-100"
                >
                  <IconClose size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="border-t border-hairline pt-3">
        {offered.length === 0 ? (
          <p className="text-[13px] text-muted">Нэмэх төрөл үлдсэнгүй.</p>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {offered.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  disabled={full}
                  onClick={() => onChange([...value, g.id])}
                  className="focus-ring inline-flex h-8 items-center gap-1 rounded-full border border-hairline px-2.5 text-[13px] text-body hover:border-ink/20 hover:text-ink disabled:opacity-40"
                >
                  <IconPlus size={12} aria-hidden />
                  {g.nameMn}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
