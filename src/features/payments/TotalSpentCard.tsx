import { useId } from 'react';
import type { PaymentsData } from '../../services/payments';
import { whole } from '../../services/wallet';

const W = 120;
const H = 44;
const PAD = 3;

/** The points of a line that climbs with the running total. A flat line along the bottom when nothing is spent. */
function linePoints(days: number[]): { x: number; y: number }[] {
  const top = Math.max(...days, 0);
  const last = Math.max(days.length - 1, 1);
  return days.map((value, i) => ({
    x: PAD + (i / last) * (W - PAD * 2),
    y: top === 0 ? H - PAD : H - PAD - (value / top) * (H - PAD * 2),
  }));
}

/** A small line of this month's spending so far. It is a picture only: the numbers beside it say it all. */
function Sparkline({ days }: { days: number[] }) {
  const id = useId();
  // One day gives one point, so there is nothing to draw a line between: start the line at zero.
  const points = linePoints(days.length > 1 ? days : [0, ...days]);
  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const end = points[points.length - 1];
  const area = `${PAD},${H} ${line} ${end.x.toFixed(1)},${H}`;
  return (
    <svg className="pay-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f46e5" stopOpacity="0.22" />
          <stop offset="1" stopColor="#4f46e5" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${id})`} />
      <polyline
        points={line}
        fill="none"
        stroke="#4f46e5"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={end.x} cy={end.y} r="3" fill="#4f46e5" />
    </svg>
  );
}

interface Props {
  summary: PaymentsData['summary'] | undefined;
  /** Whole UGX a minute, to say how many minutes the month's spending bought. */
  rate: number;
  /** Money spent each day of this month so far, adding up (see spendByDay). */
  days: number[];
}

/** What the person has spent on calls this month, in money, with the minutes it paid for. */
export function TotalSpentCard({ summary, rate, days }: Props) {
  const spent = summary?.spent_this_month ?? 0;
  const minutes = rate > 0 ? Math.round(spent / rate) : 0;
  return (
    <section className="pay-card pay-spent" aria-labelledby="pay-spent-title">
      <h2 id="pay-spent-title" className="pay-card-title">
        Total Spent
      </h2>
      <div className="pay-spent-body">
        <div>
          <strong className="pay-big">{summary ? whole(spent, 'UGX') : '—'}</strong>
          {summary && (
            <p className="pay-card-sub">
              This Month · {minutes} {minutes === 1 ? 'minute' : 'minutes'} of calls
            </p>
          )}
        </div>
        {summary && <Sparkline days={days} />}
      </div>
    </section>
  );
}
