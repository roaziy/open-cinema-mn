import type { ShowtimeFormat } from '@/lib/shared';
import { brandLogo, formatMarks, type Mark, splitBrand } from '@/lib/shared';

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

/**
 * A hall's name with its brands as logos and not as words too: "3D Dolby Vision" reads "3D" +
 * the Dolby Vision logo, "IMAX" is the logo alone. The full name stays for screen readers.
 */
export function HallName({ name, height = 10 }: { name: string; height?: number }) {
  const { text, brands } = splitBrand(name);
  if (brands.length === 0) return <>{name}</>;
  // Keep the name's own word order: "Dolby Atmos 4" leads with the logo, "3D Dolby Vision" with 3D.
  const logoFirst = /^\s*(imax|dolby)/i.test(name);
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 ${logoFirst ? 'flex-row-reverse justify-end' : ''}`}
      title={name}
    >
      <span className="sr-only">{name}</span>
      {text && (
        <span aria-hidden className="truncate">
          {text}
        </span>
      )}
      <span aria-hidden className="inline-flex items-center gap-1.5">
        {brands.map((m) => (
          <BrandLogo
            key={m}
            mark={m}
            height={m === 'DOLBY VISION' || m === 'DOLBY' ? Math.round(height * 1.6) : height}
          />
        ))}
      </span>
    </span>
  );
}
