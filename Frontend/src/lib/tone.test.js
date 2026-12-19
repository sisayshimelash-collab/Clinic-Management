import { describe, it, expect } from 'vitest';
import { toneFor, TONES } from './tone.js';

describe('toneFor', () => {
  it('is stable and always a known tone', () => {
    expect(toneFor('Abebe Kebede')).toBe(toneFor('Abebe Kebede'));
    for (const n of ['a', 'Mulu', '', null, 'Sara Tesfaye']) expect(TONES).toContain(toneFor(n));
  });
});
