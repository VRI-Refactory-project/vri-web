import { useNavigate } from 'react-router-dom';
import { whole } from '../../services/wallet';
import type { PaymentRow } from '../../services/payments';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function cost(row: PaymentRow, currency: string): string {
  if (row.status === 'free') return 'Free';
  if (row.amount === null) return '—';
  return whole(row.amount, currency);
}

/** The last few calls, each with a Book Again button that opens the booking form. */
export function RecentSessions({ rows, currency }: { rows: PaymentRow[]; currency: string }) {
  const navigate = useNavigate();
  if (rows.length === 0) return null;

  return (
    <section className="dashboard-section" aria-labelledby="dh-recent-title">
      <div className="section-header">
        <div>
          <h3 id="dh-recent-title">Recent sessions &amp; quick rebook</h3>
          <p className="dh-section-sub">Reconnect with interpreters from your past sessions</p>
        </div>
      </div>

      <div className="dh-recent mobile-data-cards">
        <table>
          <thead>
            <tr>
              <th scope="col">Interpreter</th>
              <th scope="col">Date</th>
              <th scope="col">Type</th>
              <th scope="col">Cost</th>
              <th scope="col">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const who = row.interpreter_name || row.description;
              return (
                <tr key={row.id}>
                  <td data-card-primary>
                    <span className="dh-recent-who">
                      <span className="dh-recent-avatar" aria-hidden="true">
                        {initials(who)}
                      </span>
                      {who}
                    </span>
                  </td>
                  <td data-label="Date">{day(row.date)}</td>
                  <td data-label="Type">
                    {row.duration_minutes === null ? 'Call' : `Call: ${row.duration_minutes} min`}
                  </td>
                  <td data-label="Cost">{cost(row, currency)}</td>
                  <td data-card-actions>
                    <button
                      type="button"
                      className="dh-rebook"
                      onClick={() => navigate('/dashboard/deaf/schedule')}
                    >
                      Book Again
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
