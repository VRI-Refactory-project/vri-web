import { type PaymentsData } from '../../services/payments';
import { whole } from '../../services/wallet';

/** Each kind of session keeps one colour. The legend names them, so colour is never the only clue. */
const COLOUR: Record<string, string> = {
  GENERAL: '#7a44d7',
  MEDICAL: '#2fa4d9',
  LEGAL: '#e8a317',
  OTHER: '#3fae6a',
};
const FALLBACK = '#94a3b8';
const colourOf = (category: string) => COLOUR[category] ?? FALLBACK;

const R = 15.9155; // a circle of circumference 100, so a slice's length is its percentage
const EMPTY = '#ece9f7';

type Props = { summary: PaymentsData['summary'] | undefined };

/** This month's spending as a pie split by kind of session, with the total beside it. */
export function SpendingOverview({ summary }: Props) {
  const parts = (summary?.by_category ?? []).filter((p) => p.amount > 0);
  const total = summary?.spent_this_month ?? 0;

  // Slices are sized from the parts themselves, so the pie always closes.
  const sum = parts.reduce((s, p) => s + p.amount, 0);
  const slices = parts.map((p, i) => ({
    ...p,
    share: (p.amount / sum) * 100,
    start: (parts.slice(0, i).reduce((s, q) => s + q.amount, 0) / sum) * 100,
  }));

  return (
    <div className="pay-card pay-overview" aria-labelledby="pay-overview-title">
      <h2 id="pay-overview-title" className="pay-overview-title">
        Spending Overview
      </h2>
      <div className="pay-overview-body">
        <svg
          viewBox="0 0 32 32"
          className="pay-pie"
          role="img"
          aria-label={
            slices.length
              ? `Spending this month: ${slices
                  .map((s) => `${s.label} ${Math.round(s.share)}%`)
                  .join(', ')}`
              : 'No spending this month'
          }
        >
          <circle cx="16" cy="16" r="16" fill={EMPTY} />
          {slices.length === 1 ? (
            <circle cx="16" cy="16" r="16" fill={colourOf(slices[0].category)} />
          ) : (
            // A fat stroke on a half-size circle fills the disc: each slice is one dash of it.
            slices.map((s) => (
              <circle
                key={s.category}
                cx="16"
                cy="16"
                r={R / 2}
                fill="none"
                stroke={colourOf(s.category)}
                strokeWidth={R}
                pathLength={100}
                strokeDasharray={`${s.share} ${100 - s.share}`}
                strokeDashoffset={-s.start}
                transform="rotate(-90 16 16)"
              />
            ))
          )}
        </svg>
        <div className="pay-overview-text">
          <span>Total Spent This Month</span>
          <strong className="pay-overview-amount">{summary ? whole(total, 'UGX') : '—'}</strong>
          {slices.length > 0 ? (
            <ul className="pay-legend">
              {slices.map((s) => (
                <li key={s.category}>
                  <span
                    className="pay-dot"
                    style={{ background: colourOf(s.category) }}
                    aria-hidden="true"
                  />
                  {s.label} · {Math.round(s.share)}% · {whole(s.amount, 'UGX')}
                </li>
              ))}
            </ul>
          ) : (
            summary && <span className="pay-legend-empty">Nothing paid yet this month.</span>
          )}
        </div>
      </div>
    </div>
  );
}
