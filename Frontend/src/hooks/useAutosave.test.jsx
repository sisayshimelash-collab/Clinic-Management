import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutosave } from './useAutosave.js';

const A = { symptoms: 'a', findings: '', advice: '' };
const B = { ...A, symptoms: 'ab' };
const C = { ...A, symptoms: 'abc' };

let save;
const setup = (props = {}) =>
  renderHook((p) => useAutosave({ save, initialValue: A, ...p }), { initialProps: { value: A, ...props } });
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const fail = (status, message = 'nope') => Object.assign(new Error(message), { status });

beforeEach(() => {
  vi.useFakeTimers();
  save = vi.fn(async () => ({ updated_at: '2026-12-20T08:00:00.000Z' }));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useAutosave: timing', () => {
  it('stays idle with nothing to save, then goes dirty, saving, saved after the pause', async () => {
    const { result, rerender } = setup();
    expect(result.current.status).toBe('idle');
    rerender({ value: B });
    expect(result.current.status).toBe('dirty');
    await tick(1499);
    expect(save).not.toHaveBeenCalled();
    await tick(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(B);
    expect(result.current.status).toBe('saved');
    expect(result.current.savedAt).toBe('2026-12-20T08:00:00.000Z');
  });

  it('every change restarts the timer, so fast typing sends one request', async () => {
    const { rerender } = setup();
    for (let i = 0; i < 10; i += 1) {
      rerender({ value: { ...A, symptoms: `x${i}` } });
      await tick(1000);
    }
    expect(save).not.toHaveBeenCalled();
    await tick(1500);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ ...A, symptoms: 'x9' });
  });

  it('typing back to the saved text cancels the save', async () => {
    const { result, rerender } = setup();
    rerender({ value: B });
    rerender({ value: A });
    await tick(3000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('flush saves at once and resolves true; with nothing to save it does nothing', async () => {
    const { result, rerender } = setup();
    expect(await act(() => result.current.flush())).toBe(true);
    expect(save).not.toHaveBeenCalled();
    rerender({ value: B });
    let ok;
    await act(async () => { ok = await result.current.flush(); });
    expect(ok).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(1); // the pending timer was cleared
  });

  it('does nothing when disabled', async () => {
    const { result, rerender } = setup({ enabled: false });
    rerender({ value: B, enabled: false });
    await tick(5000);
    expect(save).not.toHaveBeenCalled();
    expect(await act(() => result.current.flush())).toBe(true);
  });
});

describe('useAutosave: one request at a time', () => {
  it('text typed during a save is sent by a second request after the first ends', async () => {
    const first = deferred();
    save.mockReturnValueOnce(first.promise);
    const { result, rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('saving');
    rerender({ value: C });
    await tick(1500);
    await tick(1500);
    expect(save).toHaveBeenCalledTimes(1); // never two at once
    await act(async () => { first.resolve({ updated_at: 't1' }); });
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(C);
    expect(result.current.status).toBe('saved');
  });

  it('flush while a save runs joins it and resolves after the newest text is saved', async () => {
    const first = deferred();
    save.mockReturnValueOnce(first.promise);
    const { result, rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    rerender({ value: C });
    let done = false;
    let ok;
    act(() => { result.current.flush().then((v) => { ok = v; done = true; }); });
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { first.resolve({ updated_at: 't1' }); });
    expect(done).toBe(true);
    expect(ok).toBe(true);
    expect(save).toHaveBeenLastCalledWith(C);
  });
});

describe('useAutosave: failures', () => {
  it('keeps the text, shows failed with the message, and retry() saves again', async () => {
    save.mockRejectedValueOnce(fail(500, 'Something went wrong.'));
    const { result, rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    expect(result.current.status).toBe('failed');
    expect(result.current.error).toEqual({ message: 'Something went wrong.', status: 500 });
    await act(async () => { await result.current.retry(); });
    expect(result.current.status).toBe('saved');
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(B);
  });

  it('retries by itself after 5 s, up to 3 times, then waits for Retry', async () => {
    save.mockRejectedValue(fail(0, 'Cannot reach the server.'));
    const { result, rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    expect(save).toHaveBeenCalledTimes(1);
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(2);
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(3);
    await tick(5000);
    expect(save).toHaveBeenCalledTimes(4);
    await tick(60000);
    expect(save).toHaveBeenCalledTimes(4); // 1 try + 3 automatic retries
    expect(result.current.status).toBe('failed');
    save.mockResolvedValue({ updated_at: 'ok' });
    await act(async () => { await result.current.retry(); });
    expect(result.current.status).toBe('saved');
  });

  it('a 409 shows its message and is not retried', async () => {
    save.mockRejectedValue(fail(409, 'Notes can be written once the consultation has started.'));
    const { result, rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    await tick(60000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.error.message).toBe('Notes can be written once the consultation has started.');
  });

  it('flush resolves false after a failure', async () => {
    save.mockRejectedValue(fail(500));
    const { result, rerender } = setup();
    rerender({ value: B });
    let ok;
    await act(async () => { ok = await result.current.flush(); });
    expect(ok).toBe(false);
  });
});

describe('useAutosave: offline and leaving', () => {
  it('while offline nothing is sent; when the connection returns it saves at once', async () => {
    const { result, rerender } = setup({ connected: false });
    rerender({ value: B, connected: false });
    await tick(5000);
    expect(save).not.toHaveBeenCalled();
    expect(result.current.status).toBe('offline');
    rerender({ value: B, connected: true });
    await tick(0);
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('saved');
  });

  it('asks before closing the page while unsaved, and stops asking once saved', async () => {
    const { result, rerender } = setup();
    const prompts = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(prompts()).toBe(false);
    rerender({ value: B });
    expect(prompts()).toBe(true);
    await act(async () => { await result.current.flush(); });
    expect(prompts()).toBe(false);
  });

  it('still asks after a failed save', async () => {
    save.mockRejectedValue(fail(500));
    const { rerender } = setup();
    rerender({ value: B });
    await tick(1500);
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('sends what is left when the editor closes, and clears its listener and timers', async () => {
    const { rerender, unmount } = setup();
    rerender({ value: B });
    unmount();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(B);
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    await vi.advanceTimersByTimeAsync(10000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('saves when the browser tab is hidden', async () => {
    const { rerender } = setup();
    rerender({ value: B });
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(save).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
