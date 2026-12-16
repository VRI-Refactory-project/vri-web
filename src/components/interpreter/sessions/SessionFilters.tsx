import { useId } from 'react';
import { ArrowDownUp, Search, SlidersHorizontal } from 'lucide-react';
import {
  SORT_LABEL,
  tabCounts,
  type SessionFilter,
  type SessionSort,
} from '../../../services/interpreterSessions';
import './sessions.css';

const TABS: { key: keyof ReturnType<typeof tabCounts>; label: string }[] = [
  { key: 'all', label: 'All Sessions' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

interface SessionFiltersProps {
  filter: SessionFilter;
  onFilterChange: (filter: SessionFilter) => void;
  search: string;
  onSearchChange: (search: string) => void;
  counts: ReturnType<typeof tabCounts>;
  types: string[];
  type: string;
  onTypeChange: (type: string) => void;
  sort: SessionSort;
  onSortChange: (sort: SessionSort) => void;
}

/** The status tabs, then search, session type and sort, above the sessions table. */
export function SessionFilters({
  filter,
  onFilterChange,
  search,
  onSearchChange,
  counts,
  types,
  type,
  onTypeChange,
  sort,
  onSortChange,
}: SessionFiltersProps) {
  const typeId = useId();
  const sortId = useId();

  return (
    <div className="isn-toolbar">
      <div className="isn-tabs" role="group" aria-label="Show sessions">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            className={`isn-tab${filter === key ? ' isn-tab--on' : ''}`}
            aria-pressed={filter === key}
            onClick={() => onFilterChange(key)}
          >
            {label}
            {(key === 'all' || counts[key] > 0) && (
              <span className="isn-tab-count">{counts[key]}</span>
            )}
          </button>
        ))}
      </div>

      <div className="isn-controls">
        <label className="isn-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search by client or type..."
            aria-label="Search sessions by name"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </label>
        {/* Native selects: keyboard and screen-reader support for free. */}
        <span className="isn-select">
          <SlidersHorizontal size={15} aria-hidden="true" />
          <label htmlFor={typeId}>Filter:</label>
          <select id={typeId} value={type} onChange={(e) => onTypeChange(e.target.value)}>
            <option value="all">All</option>
            {types.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </span>
        <span className="isn-select">
          <ArrowDownUp size={15} aria-hidden="true" />
          <label htmlFor={sortId}>Sort:</label>
          <select
            id={sortId}
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SessionSort)}
          >
            {(Object.keys(SORT_LABEL) as SessionSort[]).map((key) => (
              <option key={key} value={key}>
                {SORT_LABEL[key]}
              </option>
            ))}
          </select>
        </span>
      </div>
    </div>
  );
}
