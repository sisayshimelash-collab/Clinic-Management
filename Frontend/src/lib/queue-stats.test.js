import { describe, it, expect } from 'vitest';
import { formatClockTime, greeting, pendingCall, queueStats } from './queue-stats.js';

const v = (n, status, extra = {}) => ({ id: n, queue_number: n, status, notified_at: null, registered_at: `2026-12-19T0${n}:00:00Z`, patient: { full_name: `P${n}` }, ...extra });

describe('queueStats', () => {
  it('is all zeros with next number 1 for an empty day', () => {
    expect(queueStats([])).toMatchObject({ total: 0, waiting: 0, inRoom: 0, completed: 0, skipped: 0, cancelled: 0, nextNumber: 1, nextWaiting: null, firstInRoom: null, firstRegisteredAt: null });
  });

  it('counts each tile and keeps cancelled visits out of "visits today"', () => {
    const s = queueStats([v(1, 'completed'), v(2, 'skipped'), v(3, 'called'), v(4, 'in_consultation'), v(5, 'waiting'), v(6, 'waiting'), v(7, 'cancelled')]);
    expect(s).toMatchObject({ total: 6, waiting: 2, inRoom: 2, completed: 1, skipped: 1, cancelled: 1 });
    expect(s.nextWaiting.queue_number).toBe(5);
    expect(s.firstInRoom.queue_number).toBe(3);
  });

  it('next number is the highest today plus one, cancelled numbers included (numbers are never reused)', () => {
    expect(queueStats([v(1, 'completed'), v(2, 'cancelled')]).nextNumber).toBe(3);
  });

  it('finds the earliest registration time', () => {
    expect(queueStats([v(3, 'waiting'), v(1, 'waiting')]).firstRegisteredAt).toBe('2026-12-19T01:00:00Z');
  });
});

describe('pendingCall', () => {
  it('finds a called visit that was not notified, even in a fresh list', () => {
    expect(pendingCall([v(1, 'waiting'), v(2, 'called')]).id).toBe(2);
  });
  it('ignores notified, in-consultation and waiting visits', () => {
    expect(pendingCall([v(1, 'called', { notified_at: '2026-12-19T08:00:00Z' }), v(2, 'in_consultation'), v(3, 'waiting')])).toBeNull();
  });
});

describe('time text', () => {
  it('uses the clinic time zone (UTC+3)', () => {
    expect(formatClockTime('2026-12-19T04:30:00Z')).toBe('07:30');
    expect(formatClockTime(null)).toBe('');
    expect(formatClockTime('not a date')).toBe('');
    expect(greeting(new Date('2026-12-19T04:00:00Z'))).toBe('Good morning'); // 07:00
    expect(greeting(new Date('2026-12-19T10:00:00Z'))).toBe('Good afternoon'); // 13:00
    expect(greeting(new Date('2026-12-19T16:00:00Z'))).toBe('Good evening'); // 19:00
    expect(greeting(new Date('2026-12-19T21:30:00Z'))).toBe('Good morning'); // 00:30 next day
  });
});
