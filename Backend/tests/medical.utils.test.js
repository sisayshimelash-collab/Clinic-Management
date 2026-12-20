import { describe, it, expect } from 'vitest';
import { cleanList, parseList, serializeList } from '../src/utils/medical.js';

describe('serializeList / parseList', () => {
  it('stores one item per line and reads it back', () => {
    expect(serializeList(['Penicillin', 'Sulfa drugs'])).toBe('Penicillin\nSulfa drugs');
    expect(parseList('Penicillin\nSulfa drugs')).toEqual(['Penicillin', 'Sulfa drugs']);
  });
  it('stores an empty list as NULL and reads NULL or blank as an empty list', () => {
    expect(serializeList([])).toBeNull();
    for (const empty of [null, undefined, '']) expect(parseList(empty)).toEqual([]);
  });
  it('round-trips awkward but legal text', () => {
    const items = ['Latex (gloves)', 'Nuts, all kinds', 'አለርጂ', "O'Neil's syndrome", '50% dose'];
    expect(parseList(serializeList(items))).toEqual(items);
  });
});

describe('cleanList', () => {
  it('trims, drops blanks and drops repeats ignoring case, keeping the first spelling', () => {
    expect(cleanList(['Penicillin', ' penicillin ', '', '  ', 'Sulfa']).items).toEqual(['Penicillin', 'Sulfa']);
  });
  it('accepts an empty list', () => {
    expect(cleanList([]).items).toEqual([]);
  });
  it.each([['text'], [null], [undefined], [{}], [5]])('rejects %j (not a list)', (value) => {
    expect(cleanList(value).error).toBeTruthy();
  });
  it.each([[[1]], [[null]], [[['x']]], [[{ a: 1 }]]])('rejects a list with non-text items %j', (value) => {
    expect(cleanList(value).error).toBe('Each item must be text.');
  });
  it('rejects a line break inside an item', () => {
    expect(cleanList(['a\nb']).error).toBe('An item cannot contain a line break.');
    expect(cleanList(['a\rb']).error).toBeTruthy();
  });
  it('allows 60 characters and rejects 61', () => {
    expect(cleanList(['x'.repeat(60)]).items).toHaveLength(1);
    expect(cleanList(['x'.repeat(61)]).error).toBeTruthy();
  });
  it('allows 20 items and rejects 21, counting after cleaning', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `item ${i}`);
    expect(cleanList(twenty).items).toHaveLength(20);
    expect(cleanList([...twenty, 'one more']).error).toBeTruthy();
    expect(cleanList([...twenty, ' ITEM 3 ', '']).items).toHaveLength(20); // repeat and blank do not count
  });
});
