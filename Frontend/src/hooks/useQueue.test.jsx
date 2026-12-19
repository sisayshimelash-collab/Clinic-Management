import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// A tiny stand-in for the socket: records listeners and lets a test fire events.
const fake = vi.hoisted(() => {
  const listeners = new Map();
  return {
    connected: true,
    listeners,
    on(name, fn) { listeners.set(name, [...(listeners.get(name) || []), fn]); },
    off(name, fn) { listeners.set(name, (listeners.get(name) || []).filter((f) => f !== fn)); },
    fire(name, payload) { (listeners.get(name) || []).forEach((fn) => fn(payload)); },
    count() { return [...listeners.values()].reduce((n, l) => n + l.length, 0); },
    reset() { listeners.clear(); this.connected = true; },
  };
});
const getToday = vi.hoisted(() => vi.fn());
vi.mock('../services/core/socket.client.js', () => ({ getSocket: () => fake }));
vi.mock('../services/visits/visits.service.js', () => ({ getToday }));

vi.stubEnv('VITE_APP_TIMEZONE', 'Africa/Addis_Ababa');
const { useQueue } = await import('./useQueue.js');

const patient = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: null, birth_date: null, age: 34, sex: 'female' };
const visit = (id, queue_number, status = 'waiting', extra = {}) => ({
  id, visit_date: '2026-12-18', queue_number, reason: 'Fever', status,
  registered_at: '2026-12-18T07:52:10.000Z', called_at: null, notified_at: null, started_at: null, completed_at: null, patient, ...extra,
});
const queue = (...visits) => ({ date: '2026-12-18', visits });

beforeEach(() => {
  fake.reset();
  getToday.mockReset();
  getToday.mockResolvedValue(queue(visit(2, 2), visit(1, 1)));
});

afterEach(() => vi.useRealTimers());

describe('useQueue', () => {
  it('loads today once: loading true, then false, sorted by queue number', async () => {
    const { result } = renderHook(() => useQueue());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(getToday).toHaveBeenCalledTimes(1);
    expect(result.current.visits.map((v) => v.queue_number)).toEqual([1, 2]);
    expect(result.current.date).toBe('2026-12-18');
    expect(result.current.connected).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('keeps a called visit that is not yet notified after a refresh', async () => {
    getToday.mockResolvedValue(queue(visit(1, 1, 'called', { called_at: '2026-12-18T08:00:00.000Z' })));
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.visits[0]).toMatchObject({ status: 'called', notified_at: null });
  });

  it('shows an error and retries with reload()', async () => {
    getToday.mockRejectedValueOnce(new Error('Cannot reach the server.'));
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.error).toBe('Cannot reach the server.'));
    expect(result.current.loading).toBe(false);
    await act(async () => { await result.current.reload(); });
    expect(result.current.error).toBeNull();
    expect(result.current.visits).toHaveLength(2);
  });

  it.each(['visit:created', 'visit:called', 'visit:notified', 'visit:updated'])('%s updates the list in place and keeps the order', async (event) => {
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => fake.fire(event, { visit: visit(1, 1, 'called') }));
    expect(result.current.visits.map((v) => [v.queue_number, v.status])).toEqual([[1, 'called'], [2, 'waiting']]);
    act(() => fake.fire(event, { visit: visit(3, 3) }));
    expect(result.current.visits.map((v) => v.queue_number)).toEqual([1, 2, 3]);
    expect(result.current.visits).toHaveLength(3);
  });

  it('puts a late-arriving lower number in the right place', async () => {
    getToday.mockResolvedValue(queue(visit(1, 1), visit(3, 3)));
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => fake.fire('visit:created', { visit: visit(2, 2) }));
    expect(result.current.visits.map((v) => v.queue_number)).toEqual([1, 2, 3]);
  });

  it('calls onCalled only for visit:called, never for the initial load or other events', async () => {
    const onCalled = vi.fn();
    getToday.mockResolvedValue(queue(visit(1, 1, 'called')));
    const { result } = renderHook(() => useQueue({ onCalled }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(onCalled).not.toHaveBeenCalled();
    act(() => fake.fire('visit:updated', { visit: visit(1, 1, 'in_consultation') }));
    act(() => fake.fire('visit:created', { visit: visit(2, 2) }));
    act(() => fake.fire('visit:notified', { visit: visit(1, 1, 'called') }));
    expect(onCalled).not.toHaveBeenCalled();
    act(() => fake.fire('visit:called', { visit: visit(2, 2, 'called') }));
    expect(onCalled).toHaveBeenCalledTimes(1);
    expect(onCalled).toHaveBeenCalledWith(expect.objectContaining({ id: 2, status: 'called' }));
  });

  it('uses the newest onCalled without resubscribing', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ cb }) => useQueue({ onCalled: cb }), { initialProps: { cb: first } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const listeners = fake.count();
    rerender({ cb: second });
    expect(fake.count()).toBe(listeners);
    act(() => fake.fire('visit:called', { visit: visit(1, 1, 'called') }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('shows offline on disconnect and connect_error, and reloads the whole list on reconnect', async () => {
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => fake.fire('disconnect'));
    expect(result.current.connected).toBe(false);
    getToday.mockResolvedValue(queue(visit(1, 1, 'completed'), visit(2, 2, 'called'), visit(3, 3)));
    act(() => fake.fire('connect'));
    expect(result.current.connected).toBe(true);
    await waitFor(() => expect(result.current.visits).toHaveLength(3));
    expect(getToday).toHaveBeenCalledTimes(2);
    expect(result.current.visits.map((v) => v.status)).toEqual(['completed', 'called', 'waiting']);
    act(() => fake.fire('connect_error', new Error('xhr poll error')));
    expect(result.current.connected).toBe(false);
  });

  it('does not reload on the first connect when the page started offline', async () => {
    fake.connected = false;
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.connected).toBe(false);
    act(() => fake.fire('connect'));
    expect(result.current.connected).toBe(true);
    expect(getToday).toHaveBeenCalledTimes(1);
    act(() => fake.fire('disconnect'));
    act(() => fake.fire('connect'));
    await waitFor(() => expect(getToday).toHaveBeenCalledTimes(2));
  });

  it('a slow older answer never overwrites a newer one', async () => {
    let releaseSlow;
    getToday.mockImplementationOnce(() => new Promise((resolve) => { releaseSlow = () => resolve(queue(visit(1, 1))); }));
    const { result } = renderHook(() => useQueue());
    getToday.mockResolvedValueOnce(queue(visit(1, 1), visit(2, 2), visit(3, 3)));
    await act(async () => { await result.current.reload(); });
    expect(result.current.visits).toHaveLength(3);
    await act(async () => { releaseSlow(); });
    expect(result.current.visits).toHaveLength(3);
  });

  it('rebuilds instead of mixing days when an event is for another date', async () => {
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    getToday.mockResolvedValue({ date: '2026-12-19', visits: [visit(10, 1, 'waiting', { visit_date: '2026-12-19' })] });
    act(() => fake.fire('visit:created', { visit: visit(10, 1, 'waiting', { visit_date: '2026-12-19' }) }));
    await waitFor(() => expect(result.current.date).toBe('2026-12-19'));
    expect(result.current.visits).toHaveLength(1);
  });

  it('reloads when the clinic date changes (checked every minute)', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-18T20:00:00Z')); // 23:00 on the 18th in Addis Ababa
    getToday.mockResolvedValue(queue(visit(1, 1)));
    const { result } = renderHook(() => useQueue());
    await act(async () => {});
    expect(result.current.date).toBe('2026-12-18');
    await act(async () => { vi.advanceTimersByTime(60_000); });
    expect(getToday).toHaveBeenCalledTimes(1); // still the 18th
    getToday.mockResolvedValue({ date: '2026-12-19', visits: [] });
    vi.setSystemTime(new Date('2026-12-18T21:00:30Z')); // midnight has passed
    await act(async () => { vi.advanceTimersByTime(60_000); });
    expect(getToday).toHaveBeenCalledTimes(2);
    expect(result.current.date).toBe('2026-12-19');
  });

  it('exposes upsert for pages to apply a server response', async () => {
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.upsert(visit(1, 1, 'cancelled')));
    expect(result.current.visits[0].status).toBe('cancelled');
  });

  it('does not change state optimistically: nothing changes until an event or response arrives', async () => {
    const { result } = renderHook(() => useQueue());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = result.current.visits;
    await act(async () => {});
    expect(result.current.visits).toBe(before);
  });

  it('leaves no listeners and no intervals after unmount, and ignores late answers', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let late;
    getToday.mockReturnValue(new Promise((resolve) => { late = resolve; }));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = renderHook(() => useQueue());
    expect(fake.count()).toBeGreaterThan(0);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(fake.count()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => { late(queue(visit(1, 1))); });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});
