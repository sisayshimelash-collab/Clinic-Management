import { describe, it, expect } from 'vitest';
import { formatAge, initials, formatSex } from './patient.js';

function yearsAgo(years, extraMonths = 0) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setMonth(d.getMonth() - extraMonths);
  return d.toISOString().slice(0, 10);
}

describe('formatAge', () => {
  it('shows the recorded age as entered', () => {
    expect(formatAge({ birth_date: null, age: 34 })).toBe('34 y');
  });
  it('computes whole years from a birth date', () => {
    expect(formatAge({ birth_date: yearsAgo(10, 2), age: null })).toBe('10 y');
  });
  it('prefers the birth date over the age', () => {
    expect(formatAge({ birth_date: yearsAgo(20, 1), age: 50 })).toBe('20 y');
  });
  it('shows a dash when neither is known', () => {
    expect(formatAge({ birth_date: null, age: null })).toBe('—');
  });
});

describe('initials', () => {
  it('returns up to two capital letters', () => {
    expect(initials('abebe kebede tola')).toBe('AK');
    expect(initials('Sara')).toBe('S');
    expect(initials('')).toBe('');
  });
});

describe('formatSex', () => {
  it('maps to F, M or a dash', () => {
    expect(formatSex('female')).toBe('F');
    expect(formatSex('male')).toBe('M');
    expect(formatSex(null)).toBe('—');
  });
});
