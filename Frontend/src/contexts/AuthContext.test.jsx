import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const socket = vi.hoisted(() => ({ disconnectSocket: vi.fn(), setUnauthorizedHandler: vi.fn() }));
vi.mock('../services/core/socket.client.js', () => socket);

const { AuthProvider, useAuth } = await import('./AuthContext.jsx');
const { loadAuth, saveAuth } = await import('../lib/storage.js');

function Probe() {
  const { isAuthenticated, logout } = useAuth();
  return <button onClick={logout}>{isAuthenticated ? 'signed in' : 'signed out'}</button>;
}

beforeEach(() => {
  localStorage.clear();
  socket.disconnectSocket.mockClear();
  socket.setUnauthorizedHandler.mockClear();
});

describe('AuthProvider and the socket', () => {
  it('logging out disconnects the socket and clears storage', () => {
    saveAuth({ token: 't', user: { id: 1, role: 'reception' } });
    render(<AuthProvider><Probe /></AuthProvider>);
    fireEvent.click(screen.getByText('signed in'));
    expect(socket.disconnectSocket).toHaveBeenCalledTimes(1);
    expect(loadAuth()).toBeNull();
    expect(screen.getByText('signed out')).toBeInTheDocument();
  });

  it('registers logout as the handler for an expired socket token', () => {
    saveAuth({ token: 't', user: { id: 1, role: 'reception' } });
    render(<AuthProvider><Probe /></AuthProvider>);
    const handler = socket.setUnauthorizedHandler.mock.calls.at(-1)[0];
    expect(typeof handler).toBe('function');
    act(() => handler());
    expect(socket.disconnectSocket).toHaveBeenCalled();
    expect(loadAuth()).toBeNull();
    expect(screen.getByText('signed out')).toBeInTheDocument();
  });

  it('removes the handler when the provider unmounts', () => {
    const { unmount } = render(<AuthProvider><Probe /></AuthProvider>);
    unmount();
    expect(socket.setUnauthorizedHandler).toHaveBeenLastCalledWith(null);
  });
});
