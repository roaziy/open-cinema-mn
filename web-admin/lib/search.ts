const CYR: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ө: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ү: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: 'i',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

/**
 * A loose Latin spelling of Mongolian Cyrillic or Latin text, so "tailan", "taylan" and "Тайлан"
 * all read the same. Folds the ways people type Mongolian in Latin letters: ү as v or u, ө as o,
 * х as kh or h, ц as ts or c, y for й and ы, and doubled letters.
 */
export function searchKey(text: string): string {
  return [...text.toLowerCase()]
    .map((c) => CYR[c] ?? c)
    .join('')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // ö ü → o u
    .replace(/kh/g, 'h')
    .replace(/ts/g, 'c')
    .replace(/[vw]/g, 'u')
    .replace(/y/g, 'i')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/(.)\1+/g, '$1')
    .trim();
}

/** Does `query` appear in any of `texts`, in either alphabet? */
export function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const q = searchKey(query);
  return !q || texts.some((t) => t !== undefined && searchKey(t).includes(q));
}
