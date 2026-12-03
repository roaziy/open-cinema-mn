import { env } from '../env';
import { formatMnt, formatUbTime, ubDate } from '../shared';

export type Rendered = { subject: string; html: string; text: string };

export type BookingConfirmedView = {
  orderNo: string;
  movieTitle: string;
  branchName: string;
  hallName: string;
  seats: string[];
  startsAt: Date | string;
  subtotal: number;
  couponCode: string | null;
  couponDiscount: number;
  pointsUsed: number;
  total: number;
  ticketUrl: string;
  posterUrl?: string | null;
  format?: string | null;
  ageRating?: string | null;
  branchAddress?: string | null;
};

export type ShowtimeCancelledView = {
  movieTitle: string;
  branchName: string;
  startsAt: Date | string;
  refundNote: string;
  posterUrl?: string | null;
};

const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const when = (d: Date | string) => `${ubDate(d)} ${formatUbTime(d)}`;

const WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

/** "12-р сарын 3, Пүрэв": the Ulaanbaatar date in words. */
export function longDate(d: Date | string): string {
  const [y, m, day] = ubDate(d).split('-').map(Number) as [number, number, number];
  return `${m}-р сарын ${day}, ${WEEKDAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]}`;
}

/**
 * The emails' palette. Light inline (every client), dark through classes in a
 * prefers-color-scheme block (Apple Mail, iOS Mail); Gmail ignores that block and darkens the light
 * one itself.
 */
const L = {
  page: '#F2F2F7',
  card: '#FFFFFF',
  ink: '#111114',
  muted: '#6B6B73',
  rule: '#E5E5EA',
  off: '#1E8E3E',
  action: '#2B7FFF',
};
const DARK_CSS = `@media (prefers-color-scheme: dark){
.oc-page{background:#000000 !important}
.oc-card{background:#1A1A1D !important}
.oc-ink{color:#F5F5F7 !important}
.oc-muted{color:#8E8E93 !important}
.oc-rule{border-color:#2C2C30 !important}
.oc-off{color:#34D399 !important}}`;

const FONT = "Gilroy,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0"';

const muted = (t: string, extra = '') =>
  `<div class="oc-muted" style="font-size:12px;line-height:16px;color:${L.muted}${extra}">${t}</div>`;

/** A label and a bold value under it (branch, hall). */
const field = (label: string, value: string) =>
  `${muted(label)}<div class="oc-ink" style="padding-top:3px;font-size:15px;line-height:20px;font-weight:600;color:${L.ink}">${esc(value)}</div>`;

/** A rounded card around a body of its own. */
const card = (inner: string) =>
  `<tr><td class="oc-card" style="background:${L.card};border-radius:22px">${inner}</td></tr>`;

/** The film's poster beside its title, the date in words and the time (struck through when off). */
function filmBlock(v: {
  movieTitle: string;
  startsAt: Date | string;
  posterUrl?: string | null;
  meta?: string;
  struck?: boolean;
}): string {
  const poster = v.posterUrl
    ? `<td width="84" valign="top"><img src="${esc(v.posterUrl)}" width="84" height="126" alt="" style="display:block;width:84px;height:126px;border-radius:12px;object-fit:cover"></td>`
    : '';
  const time = v.struck
    ? `<div class="oc-muted" style="font-size:30px;line-height:36px;font-weight:700;color:${L.muted};letter-spacing:-0.5px;text-decoration:line-through">`
    : `<div class="oc-ink" style="font-size:30px;line-height:36px;font-weight:700;color:${L.ink};letter-spacing:-0.5px">`;
  return (
    `<table ${TABLE}><tr>${poster}<td valign="top" style="padding-left:${poster ? 16 : 0}px">` +
    `<div class="oc-ink" style="font-size:19px;line-height:24px;font-weight:700;color:${L.ink}">${esc(v.movieTitle)}</div>` +
    (v.meta ? muted(v.meta, ';padding-top:4px;font-size:13px;line-height:18px') : '') +
    muted(esc(longDate(v.startsAt)), ';padding-top:14px;font-size:13px;line-height:18px') +
    `${time}${esc(formatUbTime(v.startsAt))}</div></td></tr></table>`
  );
}

/**
 * Every email's frame, table layout with inline styles (the provider strips scripts, forms and
 * iframes): the logo and operator, a headline with a line under it, the body rows, then a footer.
 */
function shell(o: {
  operator: string;
  title: string;
  sub: string;
  body: string;
  footer: string;
}): string {
  return (
    `<!doctype html><html lang="mn"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">` +
    `<style>${DARK_CSS}</style></head>` +
    `<body class="oc-page" style="margin:0;padding:0;background:${L.page}">` +
    `<table ${TABLE} class="oc-page" style="background:${L.page};padding:24px 12px"><tr><td align="center">` +
    `<table ${TABLE} style="max-width:440px;font-family:${FONT}">` +
    `<tr><td style="padding:4px 4px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>` +
    `<td width="28"><img src="${esc(`${env.API_PUBLIC_URL}/email/logo.png`)}" width="28" height="28" alt="" style="display:block;width:28px;height:28px;border-radius:8px"></td>` +
    `<td class="oc-ink" style="padding-left:10px;font-size:15px;font-weight:600;color:${L.ink}">${esc(o.operator)}</td>` +
    `</tr></table></td></tr>` +
    `<tr><td class="oc-ink" style="padding:0 4px 6px;font-size:26px;line-height:32px;font-weight:700;color:${L.ink}">${esc(o.title)}</td></tr>` +
    `<tr><td class="oc-muted" style="padding:0 4px 22px;font-size:15px;line-height:22px;color:${L.muted}">${esc(o.sub)}</td></tr>` +
    o.body +
    `<tr><td class="oc-muted" style="padding:28px 4px 0;font-size:12px;line-height:18px;color:${L.muted}">${o.footer}</td></tr>` +
    `</table></td></tr></table></body></html>`
  );
}

export function otpSms(code: string, operator = env.WESEND_FROM_NAME): string {
  return `${operator} код: ${code}`;
}

export function otpEmail(code: string, operator = env.WESEND_FROM_NAME): Rendered {
  const html = shell({
    operator,
    title: 'Нэвтрэх код',
    sub: `${operator}-д нэвтрэхийн тулд доорх кодыг оруулна уу.`,
    body: card(
      `<table ${TABLE}><tr><td align="center" style="padding:28px 18px">` +
        `<div class="oc-ink" style="font-size:40px;line-height:48px;font-weight:700;letter-spacing:10px;color:${L.ink}">${esc(code)}</div>` +
        muted('5 минутын дотор хүчинтэй', ';padding-top:8px;font-size:13px;line-height:18px') +
        `</td></tr></table>`,
    ),
    footer:
      'Энэ кодыг хэнд ч бүү хэлээрэй. Та нэвтрэх гэж оролдоогүй бол энэ имэйлийг үл тоомсорлоно уу.',
  });
  return {
    subject: `${operator}: нэвтрэх код`,
    html,
    text: `${operator} нэвтрэх код: ${code}\n5 минутын дотор ашиглана уу.`,
  };
}

export function bookingConfirmedEmail(
  v: BookingConfirmedView,
  operator = env.WESEND_FROM_NAME,
): Rendered {
  const seats = v.seats.join(', ');
  // Price lines only when something was taken off; each hidden when 0.
  const off: [string, string][] = [];
  if (v.couponDiscount > 0) {
    off.push([`Купон${v.couponCode ? ` ${v.couponCode}` : ''}`, `-${formatMnt(v.couponDiscount)}`]);
  }
  if (v.pointsUsed > 0) off.push(['Оноо', `-${formatMnt(v.pointsUsed)}`]);
  const priceRows: [string, string][] = off.length ? [['Үнэ', formatMnt(v.subtotal)], ...off] : [];

  const line = (k: string, val: string, cls = 'oc-ink', color = L.ink) =>
    `<tr><td class="oc-muted" style="font-size:14px;line-height:22px;color:${L.muted}">${esc(k)}</td>` +
    `<td align="right" class="${cls}" style="font-size:14px;line-height:22px;color:${color}">${esc(val)}</td></tr>`;
  const notch = (side: 'l' | 'r') =>
    `<td width="12" class="oc-page" style="height:24px;background:${L.page};border-radius:${side === 'l' ? '0 12px 12px 0' : '12px 0 0 12px'}"></td>`;
  const meta = [v.format, v.ageRating]
    .filter(Boolean)
    .map((x) => esc(String(x)))
    .join(' · ');

  const ticket =
    `<table ${TABLE}>` +
    `<tr><td style="padding:18px">${filmBlock({ ...v, meta })}</td></tr>` +
    // perforation
    `<tr><td><table ${TABLE}><tr>${notch('l')}` +
    `<td class="oc-rule" style="border-top:2px dashed ${L.rule};height:0;font-size:0;line-height:0">&nbsp;</td>${notch('r')}</tr></table></td></tr>` +
    `<tr><td style="padding:4px 18px 18px"><table ${TABLE}>` +
    `<tr><td width="50%" valign="top" style="padding-bottom:14px">${field('Салбар', v.branchName)}</td>` +
    `<td width="50%" valign="top" style="padding:0 0 14px 12px">${field('Танхим', v.hallName)}</td></tr>` +
    `<tr><td colspan="2" style="padding-bottom:16px">${muted('Суудал', ';padding-bottom:6px')}` +
    v.seats
      .map(
        (seat) =>
          `<span style="display:inline-block;padding:6px 12px;margin:0 6px 6px 0;border-radius:999px;background:${L.action};color:#ffffff;font-size:15px;font-weight:700">${esc(seat)}</span>`,
      )
      .join('') +
    `</td></tr>` +
    `<tr><td colspan="2" class="oc-rule" style="border-top:1px solid ${L.rule};padding-top:14px"><table ${TABLE}>` +
    line('Захиалга', v.orderNo) +
    priceRows
      .map(([k, val]) => (val.startsWith('-') ? line(k, val, 'oc-off', L.off) : line(k, val)))
      .join('') +
    `<tr><td class="oc-ink" style="padding-top:6px;font-size:17px;line-height:24px;font-weight:700;color:${L.ink}">Нийт төлсөн</td>` +
    `<td align="right" class="oc-ink" style="padding-top:6px;font-size:17px;line-height:24px;font-weight:700;color:${L.ink}">${esc(formatMnt(v.total))}</td></tr>` +
    `</table></td></tr></table></td></tr></table>`;

  const html = shell({
    operator,
    title: 'Захиалга баталгаажлаа',
    sub: 'Тасалбар тань бэлэн. Үүдэнд QR-ээ уншуулаад орно.',
    body:
      card(ticket) +
      `<tr><td style="padding:20px 0 0"><a href="${esc(v.ticketUrl)}" style="display:block;background:${L.action};color:#ffffff;text-decoration:none;text-align:center;font-size:16px;font-weight:600;line-height:52px;border-radius:999px">Тасалбараа харах</a></td></tr>` +
      `<tr><td class="oc-muted" style="padding:10px 4px 0;font-size:13px;line-height:19px;color:${L.muted};text-align:center">QR тасалбар болон Apple Wallet-д нэмэх товч энд байна.</td></tr>`,
    footer:
      (v.branchAddress ? `${esc(v.branchName)} · ${esc(v.branchAddress)}<br>` : '') +
      `Энэ имэйлийг ${esc(operator)}-с таны захиалгын баримт болгон илгээв.`,
  });

  const text = [
    `Захиалга баталгаажлаа ${v.orderNo}`,
    `${v.movieTitle}, ${v.branchName}, ${v.hallName}`,
    `Суудал: ${seats}`,
    `Цаг: ${when(v.startsAt)}`,
    ...priceRows.map(([k, val]) => `${k}: ${val}`),
    `Нийт: ${formatMnt(v.total)}`,
    `Тасалбар: ${v.ticketUrl}`,
  ].join('\n');
  return { subject: `${operator}: захиалга ${v.orderNo} баталгаажлаа`, html, text };
}

export function showtimeCancelledEmail(
  v: ShowtimeCancelledView,
  operator = env.WESEND_FROM_NAME,
): Rendered {
  const html = shell({
    operator,
    title: 'Үзвэр цуцлагдлаа',
    sub: 'Уучлаарай, таны захиалсан үзвэр цуцлагдсан.',
    body: card(
      `<table ${TABLE}>` +
        `<tr><td style="padding:18px">${filmBlock({ ...v, struck: true })}</td></tr>` +
        `<tr><td style="padding:0 18px 18px">${field('Салбар', v.branchName)}</td></tr>` +
        `<tr><td style="padding:0 18px 18px"><div class="oc-rule" style="border-top:1px solid ${L.rule};padding-top:14px">` +
        `<div class="oc-ink" style="font-size:15px;line-height:22px;font-weight:600;color:${L.ink}">Төлбөрийн буцаалт</div>` +
        `<div class="oc-muted" style="padding-top:4px;font-size:14px;line-height:21px;color:${L.muted}">${esc(v.refundNote)}</div>` +
        `</div></td></tr></table>`,
    ),
    footer: `Энэ имэйлийг ${esc(operator)}-с таны захиалгын талаар илгээв.`,
  });
  const text = `Үзвэр цуцлагдлаа\n${v.movieTitle}, ${v.branchName}, ${when(v.startsAt)}\n${v.refundNote}`;
  return { subject: `${operator}: үзвэр цуцлагдлаа`, html, text };
}
