import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../../contexts/AuthContext.jsx';
import { saveAuth, loadAuth } from '../../lib/storage.js';
import AppShell from './AppShell.jsx';

function renderShell(user, props = {}) {
  saveAuth({ token: 't', user });
  return render(
    <MemoryRouter initialEntries={['/reception']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>LOGIN PAGE</p>} />
          <Route path="*" element={<AppShell active="Dashboard" {...props}><p>content</p></AppShell>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const reception = { id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception' };
const doctor = { id: 2, name: 'Doctor', username: 'doctor1', role: 'doctor' };

beforeEach(() => localStorage.clear());

describe('AppShell', () => {
  it('shows the reception nav for a reception user', () => {
    renderShell(reception);
    expect(screen.getByText('Register visit')).toBeInTheDocument();
    expect(screen.getByText("Today's queue")).toBeInTheDocument();
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('shows the doctor nav for a doctor', () => {
    renderShell(doctor);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByText('Register visit')).toBeNull();
  });

  it('marks the active item', () => {
    renderShell(reception);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  it('logs out, clears auth and lands on /login', () => {
    renderShell(reception);
    fireEvent.click(screen.getByLabelText('Log out'));
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
    expect(loadAuth()).toBeNull();
  });

  it('opens and closes the mobile drawer', () => {
    renderShell(reception);
    expect(screen.queryByTestId('drawer-backdrop')).toBeNull();
    fireEvent.click(screen.getByLabelText('Open menu'));
    expect(screen.getByTestId('drawer-backdrop')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('drawer-backdrop'));
    expect(screen.queryByTestId('drawer-backdrop')).toBeNull();
  });

  it('closes the drawer when a link is chosen', () => {
    renderShell(reception);
    fireEvent.click(screen.getByLabelText('Open menu'));
    fireEvent.click(screen.getByRole('link', { name: 'Register visit' }));
    expect(screen.queryByTestId('drawer-backdrop')).toBeNull();
  });

  it('shows Offline and the banner when disconnected', () => {
    renderShell(reception, { connected: false });
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Connection lost.');
  });

  it('shows Live when connected', () => {
    renderShell(reception, { connected: true });
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
