import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '../../services/core/api.client.js';
import { saveAuth, loadAuth } from '../../lib/storage.js';

vi.mock('../../services/auth/auth.service.js', () => ({ login: vi.fn() }));
// These tests are about signing in and the route guards, not the reception page itself.
vi.mock('../Reception/Reception.jsx', () => ({ default: () => <p>Reception page</p> }));
vi.mock('../Doctor/Doctor.jsx', () => ({ default: () => <p>Doctor page</p> }));

const { login } = await import('../../services/auth/auth.service.js');
const { AuthProvider } = await import('../../contexts/AuthContext.jsx');
const { default: App } = await import('../../App.jsx');

const reception = { id: 1, name: 'Reception Desk', username: 'reception1', role: 'reception' };
const doctor = { id: 2, name: 'Doctor', username: 'doctor1', role: 'doctor' };

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

function fill(username, password) {
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: username } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
}

beforeEach(() => {
  localStorage.clear();
  login.mockReset();
});

describe('Login page', () => {
  it('signs in as reception and opens /reception', async () => {
    login.mockResolvedValue({ token: 't', user: reception });
    renderAt('/login');
    fill('  reception1 ', 'secret123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Reception page')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('reception1', 'secret123');
    expect(loadAuth().user.role).toBe('reception');
  });

  it('signs in as doctor and opens /doctor', async () => {
    login.mockResolvedValue({ token: 't', user: doctor });
    renderAt('/login');
    fill('doctor1', 'secret123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Doctor page')).toBeInTheDocument();
  });

  it('sends no request when fields are empty', () => {
    renderAt('/login');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your username.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('treats a blank username as empty', () => {
    renderAt('/login');
    fill('   ', 'secret123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter your username.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('shows the server message, clears the password and focuses it', async () => {
    login.mockRejectedValue(new ApiError({ status: 401, message: 'Wrong username or password.' }));
    renderAt('/login');
    fill('reception1', 'bad');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password.');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    await waitFor(() => expect(screen.getByLabelText('Password')).toHaveFocus());
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });

  it('shows the network error', async () => {
    login.mockRejectedValue(new ApiError({ status: 0, message: 'Cannot reach the server.' }));
    renderAt('/login');
    fill('reception1', 'x');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
  });

  it('disables the form while signing in', async () => {
    let finish;
    login.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    renderAt('/login');
    fill('reception1', 'x');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    const button = await screen.findByRole('button', { name: 'Signing in…' });
    expect(button).toBeDisabled();
    expect(screen.getByLabelText('Username')).toBeDisabled();
    finish({ token: 't', user: reception });
    expect(await screen.findByText('Reception page')).toBeInTheDocument();
  });

  it('submits with Enter (form submit)', async () => {
    login.mockResolvedValue({ token: 't', user: reception });
    renderAt('/login');
    fill('reception1', 'x');
    fireEvent.submit(screen.getByLabelText('Username').closest('form'));
    expect(await screen.findByText('Reception page')).toBeInTheDocument();
  });
});

describe('Route guards', () => {
  it('sends a signed-out visitor from /reception to /login', () => {
    renderAt('/reception');
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });

  it('sends reception away from /doctor, and the doctor away from /reception', () => {
    saveAuth({ token: 't', user: reception });
    const first = renderAt('/doctor');
    expect(screen.getByText('Reception page')).toBeInTheDocument();
    first.unmount();
    saveAuth({ token: 't', user: doctor });
    renderAt('/reception');
    expect(screen.getByText('Doctor page')).toBeInTheDocument();
  });

  it('keeps the user signed in after a refresh', () => {
    saveAuth({ token: 't', user: doctor });
    renderAt('/doctor');
    expect(screen.getByText('Doctor page')).toBeInTheDocument();
  });

  it('skips /login when already signed in', () => {
    saveAuth({ token: 't', user: reception });
    renderAt('/login');
    expect(screen.getByText('Reception page')).toBeInTheDocument();
  });

  it('redirects / to the right place', () => {
    renderAt('/');
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });
});
