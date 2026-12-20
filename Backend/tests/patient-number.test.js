import { describe, it, expect } from 'vitest';
import { formatPatientNumber, parsePatientNumber } from '../src/utils/patient-number.js';

describe('patient number', () => {
  it('formats with six digits', () => {
    expect(formatPatientNumber(231)).toBe('P-000231');
    expect(formatPatientNumber(1)).toBe('P-000001');
    expect(formatPatientNumber(1234567)).toBe('P-1234567');
  });

  it.each([['P-000231', 231], ['p-231', 231], ['231', 231], [' 231 ', 231], ['123456789', 123456789]])(
    'parses %s', (text, id) => expect(parsePatientNumber(text)).toBe(id),
  );

  it.each(['', 'mulu', '0231', '0911223344', '1234567890', 'P-0', 'P-', '-5', '2.5', '231a', null, undefined])(
    'rejects %s', (text) => expect(parsePatientNumber(text)).toBeNull(),
  );
});
