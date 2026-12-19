import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { saveAuth } from '../../lib/storage.js';
import { ApiError } from '../../services/core/api.client.js';

const useQueue = vi.hoisted(() => vi.fn());
const cancelVisit = vi.hoisted(() => vi.fn());
const markNotified = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useQueue.js', () => ({ useQueue }));
vi.mock('../../services/visits/visits.service.js', () => ({ cancelVisit, markNotified }));
vi.mock('../Doctor/Doctor.jsx', () => ({ default: () => <p>Doctor page</p> }));
vi.mock('../../lib/alert-sound.js', () => ({ playAlert: vi.fn(() => true), isAudioBlocked: () => false, resumeAudio: async () => true }));
// The panel and the card dialog have their own tests; here they only show how the page drives them.
vi.mock('../../components/RegistrationPanel/RegistrationPanel.jsx', () => ({
  default: ({ id, disabled }) => (
    <div id={id}>
      <input aria-label="search stub" />
      <p>{disabled ? 'panel paused' : 'panel ready'}</p>
    </div>
  ),
}));
vi.mock('../../components/IdCardDialog/IdCardDialog.jsx', () => ({
  default: ({ open, patient, queueNumber }) => (open ? <p>card for {patient.full_name} #{queueNumber}</p> : null),
}));

const { ToastProvider } = await import('../../components/Toast/ToastProvider.jsx');
const { AuthProvider } = await import('../../contexts/AuthContext.jsx');
const { default: App } = await import('../../App.jsx');

const p = (name) => ({ id: 1, patient_number: 'P-000001', full_name: name });
const visit = (n, status, extra = {}) => ({ id: n, queue_number: n, status, reason: `reason ${n}`, notified_at: null, called_at: null, registered_at: '2026-12-19T04:30:00Z', patient: p(`Patient ${n}`), ...extra });
const reload = vi.fn();
const upsert = vi.fn();
const queue = (over = {}) => ({ visits: [], date: '2026-12-19', loading: false, error: null, connected: true, reload, upsert, ...over });

function renderPage(role = 'reception') {
  saveAuth({ token: 't', user: { id: 1, name: 'Selam Tesfaye', username: 'u', role } });
  return render(
    <MemoryRouter initialEntries={['/reception']}>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  for (const fn of [useQueue, cancelVisit, markNotified, reload, upsert]) fn.mockReset();
  useQueue.mockReturnValue(queue());
});

describe('Reception page: access', () => {
  it('shows the dashboard to reception', () => {
    renderPage();
    expect(screen.getByText('panel ready')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Good (morning|afternoon|evening), Selam/);
  });

  it('keeps a doctor out and sends them to their own page', () => {
    renderPage('doctor');
    expect(screen.queryByText(/panel (ready|paused)/)).toBeNull();
    expect(screen.getByText('Doctor page')).toBeInTheDocument();
  });

  it('sends a signed-out visitor to the login page', () => {
    localStorage.clear();
    render(<MemoryRouter initialEntries={['/reception']}><AuthProvider><ToastProvider><App /></ToastProvider></AuthProvider></MemoryRouter>);
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
  });
});

describe('Reception page: hero and tiles', () => {
  it('shows dashes while loading', () => {
    useQueue.mockReturnValue(queue({ loading: true }));
    renderPage();
    const tile = screen.getByText('Waiting', { selector: 'p' }).parentElement;
    expect(tile).toHaveTextContent('—');
    expect(screen.getByText('Loading today’s queue…')).toBeInTheDocument();
  });

  it('derives the counts, hints and hero text from the visits', () => {
    useQueue.mockReturnValue(queue({ visits: [visit(1, 'completed'), visit(2, 'skipped'), visit(3, 'called', { notified_at: 'x' }), visit(4, 'waiting'), visit(5, 'waiting'), visit(6, 'cancelled')] }));
    renderPage();
    const tile = (label) => screen.getByText(label, { selector: 'p' }).parentElement;
    expect(tile('Visits today')).toHaveTextContent('5');
    expect(tile('Visits today')).toHaveTextContent('Since 07:30');
    expect(tile('Waiting')).toHaveTextContent('2');
    expect(tile('Waiting')).toHaveTextContent('Next: #4 Patient 4');
    expect(tile('Called / in room')).toHaveTextContent('#3 Patient 3');
    expect(tile('Completed')).toHaveTextContent('1');
    expect(tile('Skipped / cancelled')).toHaveTextContent('2');
    expect(tile('Skipped / cancelled')).toHaveTextContent('1 skipped, 1 cancelled');
    expect(screen.getByText(/2 patients are waiting\./)).toHaveTextContent('Next queue number: #7.');
  });

  it('does not show the payment or print-queue actions yet', () => {
    renderPage();
    expect(screen.queryByText('Record a payment')).toBeNull();
    expect(screen.queryByText('Print queue')).toBeNull();
    expect(screen.queryByText(/Collected today/)).toBeNull();
  });

  it('both quick actions focus the search box', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find a patient/ }));
    expect(screen.getByLabelText('search stub')).toHaveFocus();
    screen.getByLabelText('search stub').blur();
    fireEvent.click(screen.getByRole('button', { name: /Register a visit Search or create/ }));
    expect(screen.getByLabelText('search stub')).toHaveFocus();
  });
});

describe('Reception page: call alert', () => {
  const calling = [visit(12, 'called', { called_at: '2026-12-19T08:00:00Z' })];

  it('shows the alert on first render for an unnotified call (survives a refresh)', () => {
    useQueue.mockReturnValue(queue({ visits: calling }));
    renderPage();
    expect(screen.getByText('Doctor is calling #12 Patient 12')).toBeInTheDocument();
  });

  it('shows no alert once notified_at is set', () => {
    useQueue.mockReturnValue(queue({ visits: [{ ...calling[0], notified_at: '2026-12-19T08:01:00Z' }] }));
    renderPage();
    expect(screen.queryByText(/Doctor is calling/)).toBeNull();
  });

  it('Patient Notified sends the request, updates from the server answer and thanks with a toast', async () => {
    const updated = { ...calling[0], notified_at: '2026-12-19T08:01:00Z' };
    markNotified.mockResolvedValue(updated);
    useQueue.mockReturnValue(queue({ visits: calling }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Patient Notified' }));
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(updated));
    expect(markNotified).toHaveBeenCalledWith(12);
    expect(await screen.findByText('Doctor informed: #12 notified')).toBeInTheDocument();
  });

  it('shows the server message on failure, and reloads on a 409', async () => {
    markNotified.mockRejectedValue(new ApiError({ status: 409, message: 'The visit has changed.' }));
    useQueue.mockReturnValue(queue({ visits: calling }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Patient Notified' }));
    expect(await screen.findByText('The visit has changed.')).toBeInTheDocument();
    expect(reload).toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('pauses Patient Notified while offline', () => {
    useQueue.mockReturnValue(queue({ visits: calling, connected: false }));
    renderPage();
    expect(screen.getByRole('button', { name: 'Patient Notified' })).toBeDisabled();
    expect(screen.getByText(/Connection lost/)).toBeInTheDocument();
  });
});

describe('Reception page: queue actions', () => {
  const list = [visit(3, 'waiting'), visit(4, 'completed')];

  it('cancels only after confirmation, updates from the server answer and toasts', async () => {
    const cancelled = { ...list[0], status: 'cancelled' };
    cancelVisit.mockResolvedValue(cancelled);
    useQueue.mockReturnValue(queue({ visits: list }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(cancelVisit).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel visit' }));
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(cancelled));
    expect(cancelVisit).toHaveBeenCalledWith(3);
    expect(await screen.findByText('Visit #3 cancelled')).toBeInTheDocument();
  });

  it('keeps the row and shows the message when the server refuses, reloading on 409', async () => {
    cancelVisit.mockRejectedValue(new ApiError({ status: 409, message: 'Only a waiting visit can be cancelled.' }));
    useQueue.mockReturnValue(queue({ visits: list }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel visit' }));
    expect(await screen.findByText('Only a waiting visit can be cancelled.')).toBeInTheDocument();
    expect(upsert).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });

  it('Card reopens the ID card for any visit', () => {
    useQueue.mockReturnValue(queue({ visits: list }));
    renderPage();
    fireEvent.click(within(screen.getByText('Patient 4').closest('tr')).getByRole('button', { name: 'Card' }));
    expect(screen.getByText('card for Patient 4 #4')).toBeInTheDocument();
  });

  it('pauses registering and Cancel while offline', () => {
    useQueue.mockReturnValue(queue({ visits: list, connected: false }));
    renderPage();
    expect(screen.getByText('panel paused')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('shows the error state and Try again reloads', () => {
    useQueue.mockReturnValue(queue({ error: 'Cannot reach the server.' }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalled();
  });
});

describe('Reception page: sound button', () => {
  it('toggles Sound on / Muted, with aria-pressed, and remembers it', () => {
    renderPage();
    const button = screen.getByRole('button', { name: /Sound on/ });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: /Muted/ })).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('clinic.muted')).toBe('1');
  });

  it('muting leaves the banner in place', () => {
    useQueue.mockReturnValue(queue({ visits: [visit(12, 'called', { called_at: 'x' })] }));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Sound on/ }));
    expect(screen.getByText(/Doctor is calling #12/)).toBeInTheDocument();
  });
});
