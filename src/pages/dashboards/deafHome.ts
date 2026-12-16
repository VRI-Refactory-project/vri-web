import type { AvailableInterpreter } from '../../services/availableInterpreters';

/** The Home filter chips over the available interpreters ("All", then a specialisation code each). */
export const SPECIALTY_FILTERS = [
  { code: '', label: 'All' },
  { code: 'MEDICAL', label: 'Medical' },
  { code: 'LEGAL', label: 'Legal' },
  { code: 'EDUCATION', label: 'Education' },
  { code: 'GENERAL', label: 'General' },
] as const;

export type SpecialtyCode = (typeof SPECIALTY_FILTERS)[number]['code'];

/** Whether an interpreter covers the chosen chip ("All" matches everyone). */
export const coversSpecialty = (interpreter: AvailableInterpreter, code: SpecialtyCode) =>
  code === '' || interpreter.specialisations.includes(code);

/** "General / everyday, Medical / health" → "General • Medical", as on the cards. */
export const shortSpecialties = (labels: string) =>
  labels
    .split(',')
    .map((label) => label.split('/')[0].trim())
    .filter(Boolean)
    .join(' • ');

/** The Schedule form's session types that a past call's specialisation maps onto. */
const SCHEDULE_TYPES: Record<string, string> = { MEDICAL: 'medical', LEGAL: 'legal' };
/** The Schedule form's lengths for a Deaf user, in minutes. */
const SCHEDULE_LENGTHS = [15, 30, 45, 60];

/** "Book Again": the Schedule page with the past call's session type and the nearest length filled in. */
export function rebookPath(sessionType: string, minutes: number | null) {
  const params = new URLSearchParams();
  const type = SCHEDULE_TYPES[sessionType];
  if (type) params.set('type', type);
  if (minutes) {
    params.set('duration', String(SCHEDULE_LENGTHS.find((m) => m >= minutes) ?? 60));
  }
  const query = params.toString();
  return `/dashboard/deaf/schedule${query ? `?${query}` : ''}`;
}

export const ugx = (amount: number, currency = 'UGX') =>
  `${currency} ${amount.toLocaleString('en-US')}`;
