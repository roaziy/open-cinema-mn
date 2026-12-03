import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { clockUb } from '@/lib/format';
import { RESULT_TITLES, RESULT_TONES } from '@/lib/scan/card';
import type { AdminScan } from '@/lib/shared';

const TONE: Record<'admit' | 'neutral' | 'reject', BadgeTone> = {
  admit: 'success',
  neutral: 'neutral',
  reject: 'danger',
};

/** One line per scan: when, what happened, which ticket, who and where. */
export function ScanTable({ items }: { items: AdminScan[] }) {
  return (
    <div className="highlight overflow-x-auto rounded-panel border border-hairline bg-raised">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-hairline text-xs text-muted">
            <th className="px-4 py-3 font-medium">Цаг</th>
            <th className="px-4 py-3 font-medium">Үр дүн</th>
            <th className="px-4 py-3 font-medium">Тасалбар</th>
            <th className="px-4 py-3 font-medium">Ажилтан</th>
            <th className="px-4 py-3 font-medium">Салбар</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {items.map((s) => (
            <tr key={s.id}>
              <td className="px-4 py-2.5 text-ink tabular-nums">{clockUb(s.at)}</td>
              <td className="px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5">
                  <Badge tone={TONE[RESULT_TONES[s.result]]}>{RESULT_TITLES[s.result]}</Badge>
                  {s.undone && <Badge tone="neutral">буцаагдсан</Badge>}
                </span>
              </td>
              <td className="px-4 py-2.5">
                {s.ticket ? (
                  <>
                    <p className="font-medium text-ink">
                      {s.ticket.movieTitle} · {s.ticket.hallName} · {s.ticket.seatCode}
                    </p>
                    <p className="text-xs text-muted tabular-nums">
                      {s.ticket.orderNo} · үзвэр {clockUb(s.ticket.startsAt)}
                    </p>
                  </>
                ) : (
                  <span className="text-muted">Тасалбар таарсангүй</span>
                )}
              </td>
              <td className="px-4 py-2.5">
                <p className="text-body">{s.staffName}</p>
                {s.deviceLabel && <p className="text-xs text-muted">{s.deviceLabel}</p>}
              </td>
              <td className="px-4 py-2.5">
                {s.branchId ? (
                  <span className="text-body">{s.branchName}</span>
                ) : (
                  <span className="text-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
