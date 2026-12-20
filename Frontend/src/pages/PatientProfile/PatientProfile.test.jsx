import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { saveAuth } from '../../lib/storage.js';
import { ApiError } from '../../services/core/api.client.js';
import { clinicToday } from '../../lib/clinic-date.js';

const useQueue = vi.hoisted(() => vi.fn());
const patientsSvc = vi.hoisted(() => ({ getPatient: vi.fn(), getPatientVisits: vi.fn(), searchPatients: vi.fn() }));
const medicalSvc = vi.hoisted(() => ({ getMedicalInfo: vi.fn(), saveMedicalInfo: vi.fn(), getVisitNotes: vi.fn(), saveVisitNotes: vi.fn() }));
const visitsSvc = vi.hoisted(() => ({ startVisit: vi.fn(), completeVisit: vi.fn() }));
vi.mock('../../hooks/useQueue.js', () => ({ useQueue }));
vi.mock('../../services/patients/patients.service.js', () => patientsSvc);
vi.mock('../../services/medical/medical.service.js', () => medicalSvc);
vi.mock('../../services/visits/visits.service.js', () => visitsSvc);
vi.mock('../Reception/Reception.jsx', () => ({ default: () => <p>Reception page</p> }));

const { AuthProvider } = await import('../../contexts/AuthContext.jsx');
const { ToastProvider } = await import('../../components/Toast/ToastProvider.jsx');
const { default: App } = await import('../../App.jsx');

const today = clinicToday();
const patient = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female', created_at: 'x' };
const medical = (o = {}) => ({ patient_id: 231, blood_type: 'O+', allergies: ['Penicillin', 'Sulfa drugs'], chronic_conditions: ['Hypertension'], updated_at: 'x', ...o });
const rec = (o = {}) => ({ has_notes: false, notes_excerpt: null, medicine_count: 0, lab_result_count: 0, attachment_count: 0, ...o });
const hv = (id, visit_date, reason, status = 'completed', records = rec()) => ({ id, visit_date, queue_number: id, reason, status, records });
const queueVisit = (id, status) => ({ id, queue_number: 7, status, reason: 'Rash', called_at: null, started_at: null, notified_at: null, patient });
const reload = vi.fn();
const upsert = vi.fn();
const queue = (visits = [], o = {}) => ({ visits, date: today, loading: false, error: null, connected: true, reload, upsert, ...o });

function renderAt(path = '/doctor/patients/231', role = 'doctor') {
  saveAuth({ token: 't', user: { id: 2, name: 'Dr Hana', username: 'doctor1', role } });
  return render(
    <MemoryRouter initialEntries={[path]}>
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
  for (const fn of [useQueue, reload, upsert, ...Object.values(patientsSvc), ...Object.values(medicalSvc), ...Object.values(visitsSvc)]) fn.mockReset();
  useQueue.mockReturnValue(queue());
  patientsSvc.getPatient.mockResolvedValue(patient);
  patientsSvc.getPatientVisits.mockResolvedValue([hv(3, today, 'Chest pain', 'in_consultation'), hv(2, '2026-10-02', 'Follow-up', 'completed', rec({ has_notes: true, medicine_count: 2 })), hv(1, '2026-06-11', 'Dizziness')]);
  medicalSvc.getMedicalInfo.mockResolvedValue(medical());
  medicalSvc.getVisitNotes.mockImplementation(async (id) => ({ visit_id: id, symptoms: '', findings: '', advice: '', updated_at: null }));
});

describe('PatientProfile: access and ids', () => {
  it('sends a reception user to /reception', () => {
    renderAt('/doctor/patients/231', 'reception');
    expect(screen.getByText('Reception page')).toBeInTheDocument();
    expect(patientsSvc.getPatient).not.toHaveBeenCalled();
  });

  it('a non-numeric id shows "Patient not found" without any request', () => {
    renderAt('/doctor/patients/abc');
    expect(screen.getByText('Patient not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to the doctor dashboard/ })).toHaveAttribute('href', '/doctor');
    expect(patientsSvc.getPatient).not.toHaveBeenCalled();
    expect(medicalSvc.getMedicalInfo).not.toHaveBeenCalled();
  });

  it('a 404 from the server shows "Patient not found"', async () => {
    patientsSvc.getPatient.mockRejectedValue(new ApiError({ status: 404, message: 'Patient not found.' }));
    renderAt();
    expect(await screen.findByText('Patient not found')).toBeInTheDocument();
  });
});

describe('PatientProfile: loaded', () => {
  it('shows the allergy banner first, the header chips, medical info and history', async () => {
    renderAt();
    const banner = await screen.findByRole('alert');
    expect(banner).toHaveTextContent('Allergies: Penicillin, Sulfa drugs');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mulu Alemu');
    expect(screen.getByText('34 years')).toBeInTheDocument();
    expect(screen.getByText('P-000231')).toBeInTheDocument();
    expect(screen.getByText('Blood type O+')).toBeInTheDocument();
    expect(screen.getByText('Hypertension')).toBeInTheDocument();
    const items = within(await screen.findByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('· today');
    expect(items[1]).toHaveTextContent('Rx (2)');
    expect(medicalSvc.getMedicalInfo).toHaveBeenCalledWith(231);
  });

  it('shows no banner and "No allergies recorded" when there are none', async () => {
    medicalSvc.getMedicalInfo.mockResolvedValue(medical({ allergies: [], blood_type: null }));
    renderAt();
    expect(await screen.findByText('No allergies recorded')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/Blood type/, { selector: 'span' })).toBeNull();
  });

  it('says "No earlier visits" for a new patient', async () => {
    patientsSvc.getPatientVisits.mockResolvedValue([]);
    renderAt();
    expect(await screen.findByText('No earlier visits')).toBeInTheDocument();
  });

  it('a failed history does not hide the allergies, and Try again reloads only the history', async () => {
    patientsSvc.getPatientVisits.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Something went wrong.' }));
    renderAt();
    expect(await screen.findByText('Could not load the visit history')).toBeInTheDocument();
    expect(screen.getByText(/Allergies:/)).toBeInTheDocument();
    expect(screen.getByText('Sulfa drugs', { selector: 'span' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Chest pain')).toBeInTheDocument();
    expect(patientsSvc.getPatientVisits).toHaveBeenCalledTimes(2);
    expect(medicalSvc.getMedicalInfo).toHaveBeenCalledTimes(1);
    expect(patientsSvc.getPatient).toHaveBeenCalledTimes(1);
  });

  it('a failed medical call shows its own error and a retry, and the header still loads', async () => {
    medicalSvc.getMedicalInfo.mockRejectedValueOnce(new ApiError({ status: 0, message: 'Cannot reach the server.' }));
    renderAt();
    expect(await screen.findByText('Could not load medical info')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mulu Alemu');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Hypertension')).toBeInTheDocument();
  });

  it('selects the newest visit by default and another when clicked', async () => {
    renderAt();
    await screen.findByText('Chest pain');
    const buttons = screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-current') || /Dec|Oct|Jun|today/.test(b.textContent));
    expect(buttons[0]).toHaveAttribute('aria-current', 'true');
    const second = screen.getByRole('button', { name: /02 Oct 2026/ });
    fireEvent.click(second);
    await waitFor(() => expect(second).toHaveAttribute('aria-current', 'true'));
    expect(await screen.findByText(/Visit notes · 02 Oct 2026/)).toBeInTheDocument();
  });

  it('defaults to today\'s active visit even when it is not the newest entry', async () => {
    patientsSvc.getPatientVisits.mockResolvedValue([hv(9, '2099-01-01', 'Future'), hv(3, today, 'Chest pain', 'in_consultation')]);
    useQueue.mockReturnValue(queue([queueVisit(3, 'in_consultation')]));
    renderAt();
    await screen.findByText('Chest pain');
    expect(screen.getByRole('button', { name: /Chest pain/ })).toHaveAttribute('aria-current', 'true');
  });

  it('renders only the Notes tab', async () => {
    renderAt();
    await screen.findByText('Chest pain');
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toHaveTextContent('Notes');
  });
});

describe('PatientProfile: header and today\'s visit', () => {
  it('has no stepper or button when the patient has no visit today', async () => {
    renderAt();
    await screen.findByText('Mulu Alemu');
    expect(screen.queryByRole('list', { name: 'Visit progress' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Complete visit|Start consultation/ })).toBeNull();
  });

  it('follows today\'s visit live: called, then in consultation, then completed', async () => {
    useQueue.mockReturnValue(queue([queueVisit(3, 'called')]));
    const { unmount } = renderAt();
    expect((await screen.findAllByRole('button', { name: 'Start consultation' }))[0]).toBeEnabled();
    unmount();
    useQueue.mockReturnValue(queue([queueVisit(3, 'in_consultation')]));
    const second = renderAt();
    expect(await screen.findByRole('button', { name: 'Complete visit' })).toBeEnabled();
    expect(screen.getByRole('list', { name: 'Visit progress' })).toBeInTheDocument();
    second.unmount();
    useQueue.mockReturnValue(queue([queueVisit(3, 'completed')]));
    renderAt();
    await screen.findByText('Mulu Alemu');
    expect(screen.queryByRole('button', { name: /Complete visit|Start consultation/ })).toBeNull();
    expect(screen.getByRole('list', { name: 'Visit progress' })).toBeInTheDocument();
  });

  it('Start consultation calls the server once, uses its answer, and refreshes the history', async () => {
    const started = queueVisit(3, 'in_consultation');
    let finish;
    visitsSvc.startVisit.mockReturnValue(new Promise((r) => { finish = r; }));
    useQueue.mockReturnValue(queue([queueVisit(3, 'called')]));
    renderAt();
    const b = (await screen.findAllByRole('button', { name: 'Start consultation' }))[0];
    fireEvent.click(b);
    fireEvent.click(b);
    expect(visitsSvc.startVisit).toHaveBeenCalledTimes(1);
    expect(visitsSvc.startVisit).toHaveBeenCalledWith(3);
    expect(upsert).not.toHaveBeenCalled();
    finish(started);
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(started));
    await waitFor(() => expect(patientsSvc.getPatientVisits).toHaveBeenCalledTimes(2));
  });

  it('Complete visit shows a server failure and reloads the queue on 409', async () => {
    visitsSvc.completeVisit.mockRejectedValue(new ApiError({ status: 409, message: 'Already done.' }));
    useQueue.mockReturnValue(queue([queueVisit(3, 'in_consultation')]));
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Complete visit' }));
    expect(await screen.findByText('Already done.')).toBeInTheDocument();
    expect(reload).toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it('disables the visit button while offline', async () => {
    useQueue.mockReturnValue(queue([queueVisit(3, 'in_consultation')], { connected: false }));
    renderAt();
    expect(await screen.findByRole('button', { name: 'Complete visit' })).toBeDisabled();
  });
});

describe('PatientProfile: editing medical info', () => {
  it('saves, then shows what the server returned and a toast', async () => {
    medicalSvc.saveMedicalInfo.mockResolvedValue(medical({ allergies: ['Latex'], blood_type: 'A-' }));
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit medical info' }));
    fireEvent.change(screen.getByLabelText('Blood type'), { target: { value: 'A-' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Medical info saved')).toBeInTheDocument();
    expect(medicalSvc.saveMedicalInfo).toHaveBeenCalledWith(231, { blood_type: 'A-', allergies: ['Penicillin', 'Sulfa drugs'], chronic_conditions: ['Hypertension'] });
    expect(screen.getByRole('alert')).toHaveTextContent('Allergies: Latex');
    expect(screen.getByText('Blood type A-')).toBeInTheDocument();
  });

  it('Cancel discards the changes', async () => {
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit medical info' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Penicillin' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(medicalSvc.saveMedicalInfo).not.toHaveBeenCalled();
    expect(screen.getAllByText('Penicillin').length).toBeGreaterThan(0);
  });
});

describe('PatientProfile: privacy', () => {
  it('keeps medical text out of storage and the console', async () => {
    const spies = ['log', 'warn', 'error', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    renderAt();
    await screen.findByText('Hypertension');
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Penicillin|Hypertension/);
    expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/Penicillin|Hypertension/);
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
    spies.forEach((s) => s.mockRestore());
  });
});

describe('PatientProfile: notes and the visit buttons', () => {
  const inRoom = () => {
    patientsSvc.getPatientVisits.mockResolvedValue([hv(3, today, 'Chest pain', 'in_consultation'), hv(2, '2026-10-02', 'Follow-up')]);
    useQueue.mockReturnValue(queue([queueVisit(3, 'in_consultation')]));
    medicalSvc.saveVisitNotes.mockImplementation(async (id, v) => ({ visit_id: id, ...v, updated_at: '2026-12-20T07:51:00.000Z' }));
  };

  it('writes notes for today\'s visit in the Notes tab', async () => {
    inRoom();
    renderAt();
    const symptoms = await screen.findByLabelText('Symptoms');
    fireEvent.change(symptoms, { target: { value: 'Itchy rash' } });
    fireEvent.blur(symptoms);
    await waitFor(() => expect(medicalSvc.saveVisitNotes).toHaveBeenCalledWith(3, { symptoms: 'Itchy rash', findings: '', advice: '' }));
  });

  it('Complete visit saves unsaved notes first, then completes', async () => {
    inRoom();
    const order = [];
    medicalSvc.saveVisitNotes.mockImplementation(async (id, v) => { order.push('save'); return { visit_id: id, ...v, updated_at: 'x' }; });
    visitsSvc.completeVisit.mockImplementation(async () => { order.push('complete'); return queueVisit(3, 'completed'); });
    renderAt();
    fireEvent.change(await screen.findByLabelText('Symptoms'), { target: { value: 'typed, not yet saved' } });
    fireEvent.click(screen.getByRole('button', { name: 'Complete visit' }));
    await waitFor(() => expect(visitsSvc.completeVisit).toHaveBeenCalledWith(3));
    expect(order).toEqual(['save', 'complete']);
  });

  it('Complete visit still completes when the save fails, and says the notes were not saved', async () => {
    inRoom();
    medicalSvc.saveVisitNotes.mockRejectedValue(new ApiError({ status: 500, message: 'Something went wrong.' }));
    visitsSvc.completeVisit.mockResolvedValue(queueVisit(3, 'completed'));
    renderAt();
    fireEvent.change(await screen.findByLabelText('Symptoms'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Complete visit' }));
    expect(await screen.findByText(/Notes were not saved/)).toBeInTheDocument();
    await waitFor(() => expect(visitsSvc.completeVisit).toHaveBeenCalledWith(3));
    expect(screen.getByLabelText('Symptoms')).toHaveValue('x'); // the text is still on screen
  });

  it('Complete visit with all boxes empty completes without saving anything', async () => {
    inRoom();
    visitsSvc.completeVisit.mockResolvedValue(queueVisit(3, 'completed'));
    renderAt();
    await screen.findByLabelText('Symptoms');
    fireEvent.click(screen.getByRole('button', { name: 'Complete visit' }));
    await waitFor(() => expect(visitsSvc.completeVisit).toHaveBeenCalledWith(3));
    expect(medicalSvc.saveVisitNotes).not.toHaveBeenCalled();
  });

  it('switching visits saves first, and is refused (staying put) when the save fails', async () => {
    inRoom();
    medicalSvc.saveVisitNotes.mockRejectedValue(new ApiError({ status: 500, message: 'Something went wrong.' }));
    renderAt();
    fireEvent.change(await screen.findByLabelText('Symptoms'), { target: { value: 'unsaved' } });
    const old = screen.getByRole('button', { name: /02 Oct 2026/ });
    fireEvent.click(old);
    expect(await screen.findByText(/notes are not saved yet/i)).toBeInTheDocument();
    expect(old).not.toHaveAttribute('aria-current');
    expect(screen.getByLabelText('Symptoms')).toHaveValue('unsaved');
  });

  it('switching to an earlier visit shows it read-only once the notes are saved', async () => {
    inRoom();
    renderAt();
    fireEvent.change(await screen.findByLabelText('Symptoms'), { target: { value: 'saved first' } });
    fireEvent.click(screen.getByRole('button', { name: /02 Oct 2026/ }));
    await waitFor(() => expect(screen.getByText('Read only')).toBeInTheDocument());
    expect(medicalSvc.saveVisitNotes).toHaveBeenCalledWith(3, { symptoms: 'saved first', findings: '', advice: '' });
    expect(screen.getByLabelText('Symptoms')).toHaveAttribute('readonly');
  });

  it('a called visit offers Start consultation inside the Notes tab', async () => {
    patientsSvc.getPatientVisits.mockResolvedValue([hv(3, today, 'Chest pain', 'called')]);
    useQueue.mockReturnValue(queue([queueVisit(3, 'called')]));
    visitsSvc.startVisit.mockResolvedValue(queueVisit(3, 'in_consultation'));
    renderAt();
    expect(await screen.findByText('Start the consultation to write notes')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button', { name: 'Start consultation' });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]);
    await waitFor(() => expect(visitsSvc.startVisit).toHaveBeenCalledWith(3));
  });
});
