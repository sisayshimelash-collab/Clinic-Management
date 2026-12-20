import { describe, it, expect } from 'vitest';
import { formatPhone } from './phone.js';

describe('formatPhone', () => {
  it('groups a 10-digit number', () => expect(formatPhone('0943202300')).toBe('0943 202 300'));
  it('leaves other formats as they were entered', () => {
    expect(formatPhone('+251943202300')).toBe('+251943202300');
    expect(formatPhone('123')).toBe('123');
    expect(formatPhone(null)).toBe('');
  });
});
