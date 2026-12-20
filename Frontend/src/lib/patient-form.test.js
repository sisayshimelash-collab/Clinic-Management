import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AGE_OR_BIRTH, changesFor, errorsFromServer, toCreatePayload, validatePatient, valuesFromPatient } from './patient-form.js';

const ok = { full_name: 'Mulu Alemu', age: '34', birth_date: '', phone: '', sex: '' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T10:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('validatePatient', () => {
  it('accepts a name with an age, or a name with a birth date', () => {
    expect(validatePatient(ok)).toEqual({});
    expect(validatePatient({ ...ok, age: '', birth_date: '1990-05-17' })).toEqual({});
  });

  it('requires an age or a birth date, reported on age', () => {
    expect(validatePatient({ ...ok, age: '' })).toEqual({ age: AGE_OR_BIRTH });
    expect(validatePatient({ ...ok, age: '  ', birth_date: '' })).toEqual({ age: AGE_OR_BIRTH });
  });

  it.each([['', 'Enter the patient name.'], ['A', 'Enter 2 to 120 characters.'], ['x'.repeat(121), 'Enter 2 to 120 characters.']])(
    'rejects the name %j', (name, message) => expect(validatePatient({ ...ok, full_name: name }).full_name).toBe(message),
  );

  it.each(['121', '-1', '3.5', 'abc', '1e2'])('rejects age %s', (age) => {
    expect(validatePatient({ ...ok, age }).age).toBe('Age must be a whole number from 0 to 120.');
  });
  it.each(['0', '120', '34'])('accepts age %s', (age) => expect(validatePatient({ ...ok, age })).toEqual({}));

  it.each([['2026-12-19'], ['1899-12-31'], ['2026-02-30x'], ['17/05/1990']])('rejects the birth date %s', (date) => {
    expect(validatePatient({ ...ok, birth_date: date }).birth_date).toBeTruthy();
  });
  it('accepts today and the oldest allowed date', () => {
    expect(validatePatient({ ...ok, birth_date: '2026-12-18' })).toEqual({});
    expect(validatePatient({ ...ok, birth_date: '1900-01-01' })).toEqual({});
  });
  it('uses the clinic date: 21:30 UTC is already the next day in Addis Ababa', () => {
    vi.setSystemTime(new Date('2026-12-18T21:30:00Z'));
    expect(validatePatient({ ...ok, birth_date: '2026-12-19' })).toEqual({});
  });

  it.each(['0911 22 33 44', '0911-22-33-44', '+251911223344'])('accepts the phone %s', (phone) => {
    expect(validatePatient({ ...ok, phone }).phone).toBeUndefined();
  });
  it.each(['12345', 'abcdefghij', '+++++++', '0911+223344'])('rejects the phone %j', (phone) => {
    expect(validatePatient({ ...ok, phone }).phone).toBe('Enter a valid phone number.');
  });

  it('rejects an unknown sex', () => {
    expect(validatePatient({ ...ok, sex: 'other' }).sex).toBeTruthy();
    expect(validatePatient({ ...ok, sex: 'female' })).toEqual({});
  });
});

describe('toCreatePayload', () => {
  it('trims, converts the age to a number and leaves out blank fields', () => {
    expect(toCreatePayload({ full_name: '  Mulu Alemu ', age: '34', birth_date: '', phone: '', sex: '' })).toEqual({ full_name: 'Mulu Alemu', age: 34 });
    expect(toCreatePayload({ full_name: 'A B', age: '', birth_date: '1990-05-17', phone: ' 0911 22 33 44 ', sex: 'male' }))
      .toEqual({ full_name: 'A B', birth_date: '1990-05-17', phone: '0911 22 33 44', sex: 'male' });
  });
  it('keeps an age of 0', () => {
    expect(toCreatePayload({ ...ok, age: '0' }).age).toBe(0);
  });
});

describe('changesFor', () => {
  const patient = { id: 1, full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' };
  const same = valuesFromPatient(patient);

  it('is empty when nothing changed', () => {
    expect(changesFor(patient, same)).toEqual({});
    expect(changesFor(patient, { ...same, phone: '0911 22 33 44' })).toEqual({}); // same number, spaced
  });
  it('lists only what changed', () => {
    expect(changesFor(patient, { ...same, phone: '0922334455' })).toEqual({ phone: '0922334455' });
    expect(changesFor(patient, { ...same, full_name: ' Mulu Bekele ', age: '35' })).toEqual({ full_name: 'Mulu Bekele', age: 35 });
  });
  it('sends null for a cleared field', () => {
    expect(changesFor(patient, { ...same, phone: '', sex: '' })).toEqual({ phone: null, sex: null });
    expect(changesFor({ ...patient, birth_date: '1990-05-17' }, { ...valuesFromPatient({ ...patient, birth_date: '1990-05-17' }), age: '' })).toEqual({ age: null });
  });
});

describe('valuesFromPatient and errorsFromServer', () => {
  it('turns nulls into empty strings and numbers into text', () => {
    expect(valuesFromPatient({ full_name: 'A B', phone: null, birth_date: null, age: 0, sex: null })).toEqual({ full_name: 'A B', age: '0', birth_date: '', phone: '', sex: '' });
  });
  it('maps server errors to fields, first message wins', () => {
    expect(errorsFromServer({ errors: [{ field: 'phone', message: 'bad' }, { field: 'phone', message: 'again' }, { field: 'age', message: 'x' }] })).toEqual({ phone: 'bad', age: 'x' });
    expect(errorsFromServer(new Error('x'))).toEqual({});
    expect(errorsFromServer(null)).toEqual({});
  });
});
