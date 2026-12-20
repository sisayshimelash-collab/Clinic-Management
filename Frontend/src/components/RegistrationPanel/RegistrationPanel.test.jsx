import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../Toast/ToastProvider.jsx';
import { ApiError } from '../../services/core/api.client.js';
import { clearClinicCache } from '../../hooks/useClinic.js';

const searchPatients = vi.hoisted(() => vi.fn());
const createPatient = vi.hoisted(() => vi.fn());
const updatePatient = vi.hoisted(() => vi.fn());
const createVisit = vi.hoisted(() => vi.fn());
const getClinic = vi.hoisted(() => vi.fn());
vi.mock('../../services/patients/patients.service.js', () => ({ searchPatients, createPatient, updatePatient }));
vi.mock('../../services/visits/visits.service.js', () => ({ createVisit }));
vi.mock('../../services/clinic/clinic.service.js', () => ({ getClinic }));
const { default: RegistrationPanel } = await import('./RegistrationPanel.jsx');

const mulu = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' };
const newbie = { id: 232, patient_number: 'P-000232', full_name: 'Tigist Haile', phone: null, birth_date: null, age: 40, sex: null };

const register = () => screen.getByRole('button', { name: /Register visit|Registering/ });
const reason = () => screen.getByLabelText('Reason for visit');

function setup(props = {}) {
  return render(
    <ToastProvider>
      <RegistrationPanel {...props} />
    </ToastProvider>,
  );
}
function fillNewPatient(name = 'Tigist Haile', age = '40') {
  fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: name } });
  fireEvent.change(screen.getByLabelText(/Age/), { target: { value: age } });
}
async function pickMulu() {
  fireEvent.change(screen.getByLabelText('Search by name, phone or patient number'), { target: { value: 'mulu' } });
  fireEvent.click(await screen.findByText('Mulu Alemu'));
}

beforeEach(() => {
  for (const fn of [searchPatients, createPatient, updatePatient, createVisit, getClinic]) fn.mockReset();
  clearClinicCache();
  searchPatients.mockResolvedValue([mulu]);
  getClinic.mockResolvedValue({ name: 'Wollo Shine Dermatology Center', address: 'Dessie', phone: '0943202300' });
});

describe('RegistrationPanel: returning patient', () => {
  it('registers a found patient with the keyboard path: search, pick, reason, Enter', async () => {
    createVisit.mockResolvedValue({ id: 1, queue_number: 16 });
    setup();
    expect(register()).toBeDisabled();
    await pickMulu();
    expect(screen.getByText('P-000231 · 34 y · F')).toBeInTheDocument();
    expect(reason()).toHaveFocus();
    expect(register()).toBeDisabled();
    fireEvent.change(reason(), { target: { value: '  Itchy rash on arm ' } });
    expect(register()).toBeEnabled();
    fireEvent.submit(reason().closest('form'));

    await waitFor(() => expect(createVisit).toHaveBeenCalledTimes(1));
    expect(createVisit).toHaveBeenCalledWith({ patient_id: 231, reason: 'Itchy rash on arm' });
    expect(createPatient).not.toHaveBeenCalled();
    expect(await screen.findByText('Visit registered: queue number #16')).toBeInTheDocument();
    // No ID card for a returning patient. The form is ready for the next one.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(reason()).toHaveValue('');
    expect(screen.getByLabelText('Search by name, phone or patient number')).toBeInTheDocument();
    expect(register()).toBeDisabled();
  });

  it('needs a reason of at least 2 characters and says why the button is off', async () => {
    setup();
    expect(screen.getByText('Choose a patient or fill in the new patient details, then enter the reason.')).toBeInTheDocument();
    await pickMulu();
    expect(screen.getByText('Enter the reason for the visit.')).toBeInTheDocument();
    fireEvent.change(reason(), { target: { value: ' a ' } });
    expect(register()).toBeDisabled();
    fireEvent.change(reason(), { target: { value: 'ab' } });
    expect(register()).toBeEnabled();
    expect(screen.queryByText('Enter the reason for the visit.')).toBeNull();
  });

  it('"Change" goes back to searching and drops the reason', async () => {
    setup();
    await pickMulu();
    fireEvent.change(reason(), { target: { value: 'rash' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText('Search by name, phone or patient number')).toBeInTheDocument();
    expect(reason()).toHaveValue('');
  });

  it('shows the visit error and the server message for the reason field, keeping what was typed', async () => {
    createVisit.mockRejectedValue(new ApiError({ status: 400, message: 'Validation failed.', errors: [{ field: 'reason', message: 'Reason must be 2 to 255 characters.' }] }));
    setup();
    await pickMulu();
    fireEvent.change(reason(), { target: { value: 'rash' } });
    fireEvent.click(register());
    expect(await screen.findByText('Reason must be 2 to 255 characters.')).toBeInTheDocument();
    expect(reason()).toHaveValue('rash');
    expect(reason()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Mulu Alemu')).toBeInTheDocument(); // still selected
    expect(register()).toBeEnabled();
  });

  it('makes a second press impossible while the request is running', async () => {
    createVisit.mockReturnValue(new Promise(() => {}));
    setup();
    await pickMulu();
    fireEvent.change(reason(), { target: { value: 'rash' } });
    fireEvent.click(register());
    expect(await screen.findByRole('button', { name: 'Registering…' })).toBeDisabled();
    fireEvent.submit(reason().closest('form')); // Enter in the field
    expect(createVisit).toHaveBeenCalledTimes(1);
    expect(reason()).toBeDisabled();
  });

  it('edits the patient and shows the updated details', async () => {
    updatePatient.mockResolvedValue({ ...mulu, phone: '0922334455', age: 35 });
    setup();
    await pickMulu();
    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit patient details' });
    fireEvent.change(dialog.querySelector('input[type="number"]'), { target: { value: '35' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updatePatient).toHaveBeenCalledWith(231, { age: 35 }));
    expect(await screen.findByText('P-000231 · 35 y · F')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('RegistrationPanel: new patient', () => {
  it('stays disabled until the new patient is valid and a reason is given', () => {
    setup();
    fillNewPatient('Tigist Haile', '');
    fireEvent.change(reason(), { target: { value: 'rash' } });
    expect(register()).toBeDisabled(); // no age or birth date
    fireEvent.change(screen.getByLabelText(/Birth date/), { target: { value: '1985-03-02' } });
    expect(register()).toBeEnabled();
    fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: '12' } });
    expect(register()).toBeDisabled();
  });

  it('shows a field error only after the field was visited, and the age-or-birth rule after moving on', () => {
    setup();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.blur(screen.getByLabelText(/Full name/));
    expect(screen.getByText('Enter the patient name.')).toBeInTheDocument();
    expect(screen.queryByText(/Enter an age or a birth date\.$/)).toBeNull();
    fireEvent.blur(screen.getByLabelText(/Birth date/));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an age or a birth date.');
  });

  it('creates the patient, then the visit, then shows the ID card', async () => {
    createPatient.mockResolvedValue(newbie);
    createVisit.mockResolvedValue({ id: 2, queue_number: 17 });
    setup();
    fillNewPatient();
    fireEvent.change(reason(), { target: { value: 'Acne' } });
    fireEvent.click(register());

    await waitFor(() => expect(createVisit).toHaveBeenCalled());
    expect(createPatient).toHaveBeenCalledWith({ full_name: 'Tigist Haile', age: 40 });
    expect(createVisit).toHaveBeenCalledWith({ patient_id: 232, reason: 'Acne' });
    const dialog = await screen.findByRole('dialog', { name: 'Visit registered' });
    expect(dialog).toBeInTheDocument();
    expect(await screen.findByText('P-000232', { selector: '#idCard *' })).toBeInTheDocument();
    expect(screen.getAllByText('Visit registered: queue number #17').length).toBeGreaterThan(0);

    // Closing the card readies the form for the next patient.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByLabelText(/Full name/)).toHaveValue('');
    expect(reason()).toHaveValue('');
  });

  it('on a visit failure keeps the new patient, and the retry does not create a second one', async () => {
    createPatient.mockResolvedValue(newbie);
    createVisit.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Something went wrong.' })).mockResolvedValueOnce({ id: 3, queue_number: 18 });
    setup();
    fillNewPatient();
    fireEvent.change(reason(), { target: { value: 'Acne' } });
    fireEvent.click(register());

    expect(await screen.findByText('Patient saved, but the visit was not registered. Press Register visit again.')).toBeInTheDocument();
    // The new patient is now the selected one; the form is gone; the reason is kept.
    expect(screen.getByText('P-000232 · 40 y · —')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Full name/)).toBeNull();
    expect(reason()).toHaveValue('Acne');
    expect(register()).toBeEnabled();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(register());
    await waitFor(() => expect(createVisit).toHaveBeenCalledTimes(2));
    expect(createPatient).toHaveBeenCalledTimes(1);
    expect(createVisit).toHaveBeenLastCalledWith({ patient_id: 232, reason: 'Acne' });
    expect(await screen.findByText('Visit registered: queue number #18')).toBeInTheDocument();
  });

  it('maps server field errors back onto the new patient form and creates no visit', async () => {
    createPatient.mockRejectedValue(new ApiError({ status: 400, message: 'Validation failed.', errors: [{ field: 'phone', message: 'Enter a valid phone number.' }] }));
    setup();
    fillNewPatient();
    fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: '0911223344' } });
    fireEvent.change(reason(), { target: { value: 'Acne' } });
    fireEvent.click(register());
    expect(await screen.findByText('Enter a valid phone number.')).toBeInTheDocument();
    expect(createVisit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Full name/)).toHaveValue('Tigist Haile');
    // Typing in the field clears the server message.
    fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: '0911223355' } });
    expect(screen.queryByText('Enter a valid phone number.')).toBeNull();
  });
});

describe('RegistrationPanel: offline', () => {
  it('pauses registering while the connection is down and says so', async () => {
    const { rerender } = setup({ disabled: true });
    await pickMulu();
    fireEvent.change(reason(), { target: { value: 'rash' } });
    expect(register()).toBeDisabled();
    expect(screen.getByText('Waiting for the connection. Registering is paused.')).toBeInTheDocument();
    rerender(<ToastProvider><RegistrationPanel disabled={false} /></ToastProvider>);
    expect(register()).toBeEnabled();
  });
});
