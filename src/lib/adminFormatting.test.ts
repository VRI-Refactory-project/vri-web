import { describe, expect, it } from 'vitest';
import { formatAdminDate, formatAdminDateTime, formatAdminMonth } from './adminFormatting';

describe('admin date formatting', () => {
  it('uses the shared day, abbreviated month and year format', () => {
    expect(formatAdminDate('2026-11-24')).toBe('24 Nov 2026');
  });

  it('formats timestamps with a 24-hour time and supports the dashboard API format', () => {
    expect(formatAdminDateTime('2026-11-25T16:32:00')).toBe('25 Nov 2026, 16:32');
    expect(formatAdminDateTime('2026-11-28 at 17:17')).toBe('28 Nov 2026, 17:17');
  });

  it('formats rating trend months consistently', () => {
    expect(formatAdminMonth('2026-01')).toBe('Jan 2026');
    expect(formatAdminMonth('unknown')).toBe('unknown');
  });
});
