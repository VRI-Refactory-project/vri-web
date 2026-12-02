const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_AT = /^(\d{4})-(\d{2})-(\d{2})\s+at\s+(\d{1,2}):(\d{2})$/i;
const YEAR_MONTH = /^(\d{4})-(\d{2})$/;

function parseDate(value: string): Date | null {
  const dateOnly = DATE_ONLY.exec(value);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }

  const dateTimeAt = DATE_TIME_AT.exec(value);
  if (dateTimeAt) {
    return new Date(
      Number(dateTimeAt[1]),
      Number(dateTimeAt[2]) - 1,
      Number(dateTimeAt[3]),
      Number(dateTimeAt[4]),
      Number(dateTimeAt[5]),
    );
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
};

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseDate(value);
  return date ? new Intl.DateTimeFormat('en-GB', DATE_OPTIONS).format(date) : value;
}

export function formatAdminDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseDate(value);
  if (!date) return value;

  const includesTime = !DATE_ONLY.test(value) && /(?:T|\s| at )\d{1,2}:\d{2}/i.test(value);
  if (!includesTime) return formatAdminDate(value);

  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return `${formatAdminDate(value)}, ${time}`;
}

export function formatAdminMonth(value: string): string {
  const match = YEAR_MONTH.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(date);
}

export function formatAdminRole(value: string): string {
  const role = value.trim().toLowerCase();
  const labels: Record<string, string> = {
    deaf: 'DHH User',
    deaf_hoh: 'DHH User',
    interpreter: 'Interpreter',
    institution: 'Institution',
    admin: 'Admin',
  };
  return (
    labels[role] ??
    role
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(' ')
  );
}

export function formatAdminSpecialisation(value: string, other = ''): string {
  const normalized = value.trim().toUpperCase();
  if (normalized === 'OTHER' && other.trim()) return other.trim();

  const labels: Record<string, string> = {
    GENERAL: 'General',
    MEDICAL: 'Medical',
    LEGAL: 'Legal',
    OTHER: 'Other',
  };
  return (
    labels[normalized] ??
    value
      .trim()
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
      .join(' ')
  );
}

export function formatAdminSpecialisations(
  values: string | string[] | null | undefined,
  other = '',
): string {
  const list = Array.isArray(values) ? values : values ? values.split(/[,;|]/) : [];
  return list
    .map((value) => formatAdminSpecialisation(value, other))
    .filter(Boolean)
    .join(', ');
}
