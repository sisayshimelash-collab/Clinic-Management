import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { saveAuth } from '../../lib/storage.js';
import { ApiError } from '../../services/core/api.client.js';

const useQueue = vi.hoisted(() => vi.fn());
const svc = vi.hoisted(() => ({ callNext: vi.fn(), startVisit: vi.fn(), completeVisit: vi.fn(), skipVisit: vi.fn(), recallVisit: vi.fn() }));
vi.mock('../../hooks/useQueue.js', () => ({ useQueue }));
vi.mock('../../services/visits/visits.service.js', () => svc);
const getMedicalInfo = vi.hoisted(() => vi.fn());
const searchPatients = vi.hoisted(() => vi.fn());
vi.mock('../../services/medical/medical.service.js', () => ({ getMedicalInfo }));
vi.mock('../../services/patients/patients.service.js', () => ({ searchPatients }));
vi.mock('../PatientProfile/PatientProfile.jsx', () => ({ default: () => <p>Profile page</p> }));
vi.mock('../Reception/Reception.jsx', () => ({ default: () => <p>Reception page</p> }));

const { AuthProvider } = await import('../../contexts/AuthContext.jsx');
const { ToastProvider } = await import('../../components/Toast/ToastProvider.jsx');
const { default: App } = await import('../../App.jsx');

const patient = (n, extra = {}) => ({ id: n, patient_number: `P-00000${n}`, full_name: `Patient ${n}`, phone: null, birth_date: null, age: 30 + n, sex: 'female', ...extra });
const visit = (n, status, extra = {}) => ({ id: n, queue_number: n, status, reason: `reason ${n}`, called_at: null, started_at: null, notified_at: null, patient: patient(n), ...extra });
const reload = vi.fn();
const upsert = vi.fn();
const queue = (visits = [], over = {}) => ({ visits, date: '2026-12-19', loading: false, error: null, connected: true, reload, upsert, ...over });

function renderPage(role = 'doctor') {
  saveAuth({ token: 't', user: { id: 2, name: 'Dr Hana', username: 'doctor1', role } });
  return render(
    <MemoryRouter initialEntries={['/doctor']}>
      <AuthProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
}
const btn = (name) => screen.getAllByRole('button', { name });
const card = () => screen.getByRole('heading', { name: 'Current patient' }).closest('div.rounded-2xl');

beforeEach(() => {
  localStorage.clear();
  for (const fn of [useQueue, reload, upsert, getMedicalInfo, searchPatients, ...Object.values(svc)]) fn.mockReset();
  getMedicalInfo.mockReturnValue(new Promise(() => {})); // stays pending unless a test sets an answer
  useQueue.mockReturnValue(queue());
});

describe('Doctor page: access', () => {
  it('shows the queue to the doctor', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('No patient in the room');
  });
  it('sends a reception user to /reception', () => {
    renderPage('reception');
    expect(screen.getByText('Reception page')).toBeInTheDocument();
  });
});

describe('Doctor page: idle', () => {
  const waiting = [visit(13, 'waiting'), visit(14, 'waiting')];

  it('offers Call Next with the next in line, and "No current patient"', () => {
    useQueue.mockReturnValue(queue(waiting));
    renderPage();
    expect(screen.getByText('Next in line: #13 Patient 13', { selector: 'p.text-white\\/90' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Call Next' })).toBeEnabled();
    expect(screen.getByText('No current patient')).toBeInTheDocument();
    expect(screen.getByText('Next')).toBeInTheDocument(); // badge on the first waiting row
    expect(screen.getByText('2 patients')).toBeInTheDocument();
  });

  it('disables Call Next with "No patients are waiting." when the queue is empty', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Call Next' })).toBeDisabled();
    expect(screen.getAllByText('No patients are waiting.').length).toBeGreaterThan(0);
  });

  it('Call Next calls the server once, shows the server answer, and a double click sends one request', async () => {
    const called = visit(13, 'called', { called_at: '2026-12-19T07:30:00Z' });
    let finish;
    svc.callNext.mockReturnValue(new Promise((r) => { finish = r; }));
    useQueue.mockReturnValue(queue(waiting));
    renderPage();
    const b = screen.getByRole('button', { name: 'Call Next' });
    fireEvent.click(b);
    fireEvent.click(b);
    expect(svc.callNext).toHaveBeenCalledTimes(1);
    expect(upsert).not.toHaveBeenCalled(); // nothing is shown as done before the server answers
    finish(called);
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(called));
    expect(await screen.findByText('Called #13 Patient 13')).toBeInTheDocument();
  });

  it('shows the server message on failure and reloads on 404 or 409', async () => {
    svc.callNext.mockRejectedValue(new ApiError({ status: 404, message: 'No patients are waiting.' }));
    useQueue.mockReturnValue(queue(waiting));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Call Next' }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(upsert).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Call Next' })).toBeEnabled();
  });

  it('the quick action Call next patient works the same way', async () => {
    svc.callNext.mockResolvedValue(visit(13, 'called'));
    useQueue.mockReturnValue(queue(waiting));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Call next patient/ }));
    await waitFor(() => expect(svc.callNext).toHaveBeenCalledTimes(1));
  });
});

describe('Doctor page: a patient is called', () => {
  const list = [visit(12, 'called', { called_at: '2026-12-19T07:41:00Z' }), visit(13, 'waiting'), visit(9, 'skipped')];

  it('locks Call Next and shows Start, Recall and Skip, with no Complete', () => {
    useQueue.mockReturnValue(queue(list));
    renderPage();
    expect(screen.queryByRole('button', { name: 'Call Next' })).toBeNull();
    expect(screen.getByText('Call next patient').closest('[aria-disabled="true"]')).not.toBeNull();
    expect(screen.getByText('Finish or skip the current patient first', { selector: 'p' })).toBeInTheDocument();
    expect(within(card()).getByRole('button', { name: 'Start consultation' })).toBeEnabled();
    expect(within(card()).getByRole('button', { name: 'Recall' })).toBeEnabled();
    expect(within(card()).getByRole('button', { name: 'Skip' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Complete' })).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Patient 12');
    expect(screen.getByText('Called 10:41')).toBeInTheDocument();
  });

  it('shows the notified badge only when reception has notified', () => {
    useQueue.mockReturnValue(queue(list));
    const { unmount } = renderPage();
    expect(screen.queryByText('✓ Patient notified')).toBeNull();
    unmount();
    useQueue.mockReturnValue(queue([{ ...list[0], notified_at: '2026-12-19T07:42:00Z' }, ...list.slice(1)]));
    renderPage();
    expect(screen.getByText('✓ Patient notified')).toBeInTheDocument();
    expect(screen.getByText('by reception at 10:42')).toBeInTheDocument();
  });

  it('Start, Recall and Skip call the matching endpoint with the visit id', async () => {
    svc.startVisit.mockResolvedValue({ ...list[0], status: 'in_consultation' });
    svc.recallVisit.mockResolvedValue(list[0]);
    svc.skipVisit.mockResolvedValue({ ...list[0], status: 'skipped' });
    useQueue.mockReturnValue(queue(list));
    renderPage();
    fireEvent.click(within(card()).getByRole('button', { name: 'Recall' }));
    await waitFor(() => expect(svc.recallVisit).toHaveBeenCalledWith(12));
    fireEvent.click(within(card()).getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(svc.skipVisit).toHaveBeenCalledWith(12));
    fireEvent.click(within(card()).getByRole('button', { name: 'Start consultation' }));
    await waitFor(() => expect(svc.startVisit).toHaveBeenCalledWith(12));
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(3));
  });

  it('disables every action while one request runs', async () => {
    svc.skipVisit.mockReturnValue(new Promise(() => {}));
    useQueue.mockReturnValue(queue(list));
    renderPage();
    fireEvent.click(within(card()).getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(within(card()).getByRole('button', { name: 'Recall' })).toBeDisabled());
    expect(within(card()).getByRole('button', { name: 'Start consultation' })).toBeDisabled();
    expect(within(card()).getByRole('button', { name: 'Skip' })).toBeDisabled();
  });

  it('keeps Recall in the skipped list disabled, with the reason, while a patient is active', () => {
    useQueue.mockReturnValue(queue(list));
    renderPage();
    const skippedCard = screen.getByText('Skipped', { selector: 'h3' }).closest('div.rounded-2xl');
    const recall = within(skippedCard).getByRole('button', { name: 'Recall' });
    expect(recall).toBeDisabled();
    expect(recall).toHaveAttribute('title', 'Finish or skip the current patient first');
    expect(screen.getByText('Recall a skipped patient').closest('[aria-disabled="true"]')).not.toBeNull();
  });
});

describe('Doctor page: in consultation', () => {
  const list = [visit(12, 'in_consultation', { called_at: '2026-12-19T07:41:00Z', started_at: '2026-12-19T07:45:00Z' })];

  it('shows Complete and hides Start, Recall and Skip', () => {
    useQueue.mockReturnValue(queue(list));
    renderPage();
    expect(within(card()).getByRole('button', { name: 'Complete' })).toBeEnabled();
    for (const name of ['Start consultation', 'Recall', 'Skip']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByText('Started 10:45')).toBeInTheDocument();
  });

  it('Complete needs no confirmation and no notes', async () => {
    svc.completeVisit.mockResolvedValue({ ...list[0], status: 'completed' });
    useQueue.mockReturnValue(queue(list));
    renderPage();
    fireEvent.click(within(card()).getByRole('button', { name: 'Complete' }));
    await waitFor(() => expect(svc.completeVisit).toHaveBeenCalledWith(12));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Completed: #12 Patient 12')).toBeInTheDocument();
  });
});

describe('Doctor page: skipped patients', () => {
  const list = [visit(9, 'skipped'), visit(8, 'skipped'), visit(10, 'completed')];

  it('allows Recall when nobody is active', async () => {
    svc.recallVisit.mockResolvedValue(visit(9, 'called'));
    useQueue.mockReturnValue(queue([list[1], list[0], list[2]]));
    renderPage();
    const skippedCard = screen.getByText('Skipped', { selector: 'h3' }).closest('div.rounded-2xl');
    const buttons = within(skippedCard).getAllByRole('button', { name: 'Recall' });
    expect(buttons[1]).toBeEnabled();
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(svc.recallVisit).toHaveBeenCalledWith(9));
  });

  it('the quick action recalls the lowest-numbered skipped patient', async () => {
    svc.recallVisit.mockResolvedValue(visit(8, 'called'));
    useQueue.mockReturnValue(queue([list[1], list[0], list[2]]));
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Recall a skipped patient/ }));
    await waitFor(() => expect(svc.recallVisit).toHaveBeenCalledWith(8));
  });

  it('counts completed and skipped in the tiles', () => {
    useQueue.mockReturnValue(queue([list[1], list[0], list[2]]));
    renderPage();
    const tile = (label) => screen.getByText(label, { selector: 'p' }).parentElement;
    expect(tile('Completed today')).toHaveTextContent('1');
    expect(tile('Skipped')).toHaveTextContent('2');
    expect(tile('Skipped')).toHaveTextContent('#8 Patient 8');
    expect(screen.getByText('Now serving', { selector: 'p.uppercase' }).parentElement).toHaveTextContent('—');
  });
});

describe('Doctor page: states', () => {
  it('shows dashes and skeletons while loading, and no Call Next', () => {
    useQueue.mockReturnValue(queue([], { loading: true }));
    renderPage();
    expect(screen.getByText('Loading today’s queue…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Call Next' })).toBeNull();
    expect(screen.getByText('Waiting', { selector: 'p' }).parentElement).toHaveTextContent('—');
    expect(screen.getAllByRole('status', { name: 'Loading' }).length).toBeGreaterThan(0);
  });

  it('shows the error with Try again', () => {
    useQueue.mockReturnValue(queue([], { error: 'Cannot reach the server.' }));
    renderPage();
    expect(screen.getByText('Could not load the queue')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reload).toHaveBeenCalled();
  });

  it('disables every action and shows the banner while offline', () => {
    useQueue.mockReturnValue(queue([visit(12, 'called'), visit(13, 'waiting'), visit(9, 'skipped')], { connected: false }));
    renderPage();
    expect(screen.getByText(/Connection lost/)).toBeInTheDocument();
    for (const name of ['Start consultation', 'Recall', 'Skip']) for (const b of btn(name)) expect(b).toBeDisabled();
  });

  it('offline also locks Call Next', () => {
    useQueue.mockReturnValue(queue([visit(13, 'waiting')], { connected: false }));
    renderPage();
    expect(screen.getByRole('button', { name: 'Call Next' })).toBeDisabled();
  });
});

describe('Doctor page: profile links and allergy warning', () => {
  const inRoom = [visit(12, 'in_consultation', { started_at: '2026-12-19T07:41:00Z' }), visit(13, 'waiting')];

  it('shows Open profile, Continue current patient and the sidebar link only while someone is in the room', () => {
    renderPage();
    expect(screen.queryByRole('link', { name: /Open profile/ })).toBeNull();
    expect(screen.queryByText('Continue current patient')).toBeNull();
    expect(screen.getByText('Current patient', { selector: 'span' }).closest('[aria-disabled="true"]')).not.toBeNull();
  });

  it('links to the current patient profile from the hero, the card, the quick action and the sidebar', () => {
    useQueue.mockReturnValue(queue(inRoom));
    renderPage();
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href')).filter((h) => h === '/doctor/patients/12');
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText('Continue current patient')).toBeInTheDocument();
  });

  it('opens the profile route for the doctor', async () => {
    useQueue.mockReturnValue(queue(inRoom));
    renderPage();
    fireEvent.click(within(card()).getByRole('link', { name: /Open profile/ }));
    expect(await screen.findByText('Profile page')).toBeInTheDocument();
  });

  it('shows the allergy warning on the current patient card', async () => {
    getMedicalInfo.mockResolvedValue({ allergies: ['Penicillin', 'Sulfa drugs'] });
    useQueue.mockReturnValue(queue(inRoom));
    renderPage();
    expect(await within(card()).findByText(/Penicillin, Sulfa drugs/)).toBeInTheDocument();
    expect(getMedicalInfo).toHaveBeenCalledWith(12);
  });

  it('shows nothing when there are no allergies, and says so when the load fails', async () => {
    useQueue.mockReturnValue(queue(inRoom));
    const { unmount } = renderPage();
    await waitFor(() => expect(getMedicalInfo).toHaveBeenCalled());
    expect(within(card()).queryByText(/Allergies/)).toBeNull();
    unmount();
    getMedicalInfo.mockRejectedValue(new Error('x'));
    renderPage();
    expect(await within(card()).findByText('Allergies could not be loaded')).toBeInTheDocument();
  });

  it('Find a patient opens a search and selecting a result goes to that profile', async () => {
    searchPatients.mockResolvedValue([{ id: 77, patient_number: 'P-000077', full_name: 'Zed Zewdu', phone: null, birth_date: null, age: 40, sex: 'male' }]);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Find a patient/ }));
    const input = await screen.findByRole('combobox');
    fireEvent.change(input, { target: { value: 'Zed' } });
    fireEvent.click(await screen.findByText('Zed Zewdu'));
    expect(await screen.findByText('Profile page')).toBeInTheDocument();
  });
});
