import { ArrowUpRight } from 'lucide-react';
import { PROVIDER_LABEL, type PaymentsData } from '../../services/payments';
import { whole, type Network } from '../../services/wallet';

/** Each network keeps one colour everywhere. The legend names them, so colour is never the only clue. */
const COLOUR: Record<Network, string> = { MTN: '#e8a317', AIRTEL: '#d64545' };
const RING = 15.9155; // radius for a circle whose circumference is 100, so a share is its percentage
const EMPTY_RING = '#ece9f7';

type Props = { summary: PaymentsData['summary'] | undefined };

/** This month's spending as a ring split by network, with the total in the middle. */
export function SpendingOverview({ summary }: Props) {
  const parts = (summary?.by_provider ?? []).filter((p) => p.amount > 0);
  const total = summary?.spent_this_month ?? 0;

  // Each arc starts where the one before it ended. The shares are worked out from the parts themselves,
  // so the ring always closes, even if the month's total and the parts ever disagree.
  const sum = parts.reduce((sum, p) => sum + p.amount, 0);
  const arcs = parts.map((p, i) => ({
    ...p,
    share: (p.amount / sum) * 100,
    offset: (parts.slice(0, i).reduce((sum, q) => sum + q.amount, 0) / sum) * 100,
  }));

  return (
    <div className="pay-card pay-overview" aria-labelledby="pay-overview-title">
      <h2 id="pay-overview-title" className="pay-overview-title">
        Spending Overview
      </h2>
      <div className="pay-overview-body">
        <svg
          viewBox="0 0 36 36"
          className="pay-donut"
          role="img"
          aria-label={`${whole(total, 'UGX')} spent this month`}
        >
          <circle cx="18" cy="18" r={RING} fill="none" stroke={EMPTY_RING} strokeWidth="5" />
          {arcs.map((a) => (
            <circle
              key={a.provider}
              cx="18"
              cy="18"
              r={RING}
              fill="none"
              stroke={COLOUR[a.provider]}
              strokeWidth="5"
              strokeDasharray={`${a.share} ${100 - a.share}`}
              strokeDashoffset={25 - a.offset}
            />
          ))}
        </svg>
        <div className="pay-overview-text">
          <strong className="pay-overview-amount">
            {summary ? whole(total, 'UGX') : '—'}
            {total > 0 && <ArrowUpRight size={16} aria-hidden="true" />}
          </strong>
          <span>This Month</span>
          {arcs.length > 0 && (
            <ul className="pay-legend">
              {arcs.map((a) => (
                <li key={a.provider}>
                  <span
                    className="pay-dot"
                    style={{ background: COLOUR[a.provider] }}
                    aria-hidden="true"
                  />
                  {PROVIDER_LABEL[a.provider]}: {whole(a.amount, 'UGX')}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
