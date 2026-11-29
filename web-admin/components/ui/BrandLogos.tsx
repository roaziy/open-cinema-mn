import type { ShowtimeFormat } from '@/lib/shared';
import { brandLogo, formatMarks, type Mark } from '@/lib/shared';

/** One brand mark (IMAX, Dolby …) as its real logo, sized by height, in the current text colour. */
export function BrandLogo({ mark, height = 12 }: { mark: Mark; height?: number }) {
  const logo = brandLogo(mark);
  if (!logo) return null;
  return (
    <svg
      role="img"
      aria-label={mark}
      viewBox={logo.viewBox}
      height={height}
      width={Math.round(height * logo.ratio)}
      fill="currentColor"
      className="inline-block shrink-0"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: fixed logo markup from the shared module, never user input
      dangerouslySetInnerHTML={{ __html: logo.body }}
    />
  );
}

/** The brand logos a hall or showing carries (from its format and the hall's name). */
export function BrandLogos({
  format = '2D',
  hallName,
  height = 12,
}: {
  format?: ShowtimeFormat;
  hallName: string;
  height?: number;
}) {
  const brands = formatMarks(format, hallName).marks.filter((m) => brandLogo(m));
  if (brands.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      {brands.map((m) => (
        <BrandLogo
          key={m}
          mark={m}
          height={m.startsWith('DOLBY') && m !== 'DOLBY ATMOS' ? height * 1.6 : height}
        />
      ))}
    </span>
  );
}
