import { describe, it, expect, vi, beforeEach } from 'vitest';

const created = vi.hoisted(() => []);
const ioMock = vi.hoisted(() => vi.fn((url, options) => {
  const handlers = {};
  const socket = {
    url, options, handlers,
    on: vi.fn((name, fn) => { handlers[name] = fn; }),
    removeAllListeners: vi.fn(),
    disconnect: vi.fn(),
  };
  created.push(socket);
  return socket;
}));
vi.mock('socket.io-client', () => ({ io: ioMock }));
vi.stubEnv('VITE_API_URL', 'http://localhost:5000');

const { getSocket, disconnectSocket, setUnauthorizedHandler } = await import('./socket.client.js');
const { saveAuth } = await import('../../lib/storage.js');

beforeEach(() => {
  disconnectSocket();
  created.length = 0;
  ioMock.mockClear();
  setUnauthorizedHandler(null);
  localStorage.clear();
});

describe('socket client', () => {
  it('creates one shared connection to the API with reconnection on', () => {
    const a = getSocket();
    const b = getSocket();
    expect(a).toBe(b);
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(created[0].url).toBe('http://localhost:5000');
    expect(created[0].options.reconnection).toBe(true);
  });

  it('sends the token that is stored at the time of each connection', () => {
    saveAuth({ token: 'first', user: { id: 1 } });
    const socket = getSocket();
    const send = vi.fn();
    socket.options.auth(send);
    expect(send).toHaveBeenCalledWith({ token: 'first' });
    saveAuth({ token: 'second', user: { id: 1 } });
    socket.options.auth(send);
    expect(send).toHaveBeenLastCalledWith({ token: 'second' });
  });

  it('signs the user out when the server says unauthorized', () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    getSocket().handlers.connect_error(new Error('unauthorized'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not sign the user out for other connection errors', () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    getSocket().handlers.connect_error(new Error('xhr poll error'));
    expect(handler).not.toHaveBeenCalled();
  });

  it('disconnectSocket closes the socket, removes listeners and forgets it', () => {
    const first = getSocket();
    disconnectSocket();
    expect(first.removeAllListeners).toHaveBeenCalled();
    expect(first.disconnect).toHaveBeenCalled();
    expect(getSocket()).not.toBe(first);
    expect(() => { disconnectSocket(); disconnectSocket(); }).not.toThrow();
  });
});
