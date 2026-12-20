import { describe, it, expect } from 'vitest';
import { clinicToday, formatVisitDate } from './clinic-date.js';

describe('formatVisitDate', () => {
  it('formats YYYY-MM-DD as "18 Dec 2026"', () => {
    expect(formatVisitDate('2026-12-18')).toBe('18 Dec 2026');
    expect(formatVisitDate('2026-01-05')).toBe('05 Jan 2026');
    expect(formatVisitDate('2026-12-18T00:00:00.000Z')).toBe('18 Dec 2026');
  });
  it('shows a dash for anything else', () => {
    expect(formatVisitDate(null)).toBe('—');
    expect(formatVisitDate('nope')).toBe('—');
  });
});

describe('clinicToday', () => {
  it('returns YYYY-MM-DD', () => {
    expect(clinicToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
