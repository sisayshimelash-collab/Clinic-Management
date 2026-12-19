import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.stubEnv('VITE_API_URL', 'http://localhost:5000');
const { api, ApiError } = await import('../services/core/api.client.js');
const { saveAuth, loadAuth } = await import('./storage.js');

function adapterFor(handler) {
  return (config) => handler(config);
}

describe('api client', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('location', { assign: vi.fn() });
  });

  it('sends the stored token', async () => {
    saveAuth({ token: 'abc', user: { id: 1 } });
    let seen;
    await api.get('/x', {
      adapter: adapterFor((c) => {
        seen = c.headers.Authorization;
        return Promise.resolve({ data: {}, status: 200, headers: {}, config: c });
      }),
    });
    expect(seen).toBe('Bearer abc');
  });

  it('turns a network failure into status 0', async () => {
    await expect(
      api.get('/x', { adapter: () => Promise.reject(Object.assign(new Error('net'), { config: {} })) }),
    ).rejects.toMatchObject({ status: 0, message: 'Cannot reach the server.' });
  });

  it('clears auth and goes to /login on a 401 elsewhere', async () => {
    saveAuth({ token: 'abc', user: { id: 1 } });
    const reject401 = (c) =>
      Promise.reject({ config: c, response: { status: 401, data: { message: 'Invalid or expired token.' } } });
    await expect(api.get('/clinic', { adapter: reject401 })).rejects.toBeInstanceOf(ApiError);
    expect(loadAuth()).toBeNull();
    expect(window.location.assign).toHaveBeenCalledWith('/login');
  });

  it('does not redirect on a failed login', async () => {
    const reject401 = (c) =>
      Promise.reject({ config: c, response: { status: 401, data: { message: 'Wrong username or password.' } } });
    await expect(api.post('/auth/login', {}, { adapter: reject401 })).rejects.toMatchObject({
      status: 401,
      message: 'Wrong username or password.',
    });
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('passes a cancelled request through instead of calling it a network failure', async () => {
    const controller = new AbortController();
    controller.abort();
    const { default: axios } = await import('axios');
    const err = await api.get('/x', { signal: controller.signal, adapter: () => Promise.reject(new axios.CanceledError()) }).catch((e) => e);
    expect(axios.isCancel(err)).toBe(true);
    expect(err).not.toBeInstanceOf(ApiError);
  });
});
