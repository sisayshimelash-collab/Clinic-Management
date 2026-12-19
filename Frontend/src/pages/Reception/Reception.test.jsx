import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { saveAuth } from '../../lib/storage.js';

const useQueue = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useQueue.js', () => ({ useQueue }));
// The panel has its own tests; here it only has to show whether it was told to pause.
vi.mock('../../components/RegistrationPanel/RegistrationPanel.jsx', () => ({
  default: ({ disabled }) => <p>{disabled ? 'panel paused' : 'panel ready'}</p>,
}));

const { AuthProvider } = await import('../../contexts/AuthContext.jsx');
const { default: App } = await import('../../App.jsx');

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  useQueue.mockReset();
  useQueue.mockReturnValue({ connected: true, visits: [], date: '2026-12-19', loading: false, error: null });
});

describe('Reception page', () => {
  it('shows the registration panel to reception', () => {
    saveAuth({ token: 't', user: { id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception' } });
    renderAt('/reception');
    expect(screen.getByText('panel ready')).toBeInTheDocument();
  });

  it('pauses the panel while the live connection is down', () => {
    useQueue.mockReturnValue({ connected: false, visits: [], date: '', loading: true, error: null });
    saveAuth({ token: 't', user: { id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception' } });
    renderAt('/reception');
    expect(screen.getByText('panel paused')).toBeInTheDocument();
  });

  it('keeps a doctor out and sends them to their own page', () => {
    saveAuth({ token: 't', user: { id: 2, name: 'Doctor', username: 'doctor1', role: 'doctor' } });
    renderAt('/reception');
    expect(screen.queryByText(/panel (ready|paused)/)).toBeNull();
    expect(screen.getByText(/Doctor \(T-24\)/)).toBeInTheDocument();
  });

  it('sends a signed-out visitor to the login page', () => {
    renderAt('/reception');
    expect(screen.queryByText(/panel (ready|paused)/)).toBeNull();
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });
});
