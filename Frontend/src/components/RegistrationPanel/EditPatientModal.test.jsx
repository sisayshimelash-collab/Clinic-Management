import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '../Toast/ToastProvider.jsx';
import { ApiError } from '../../services/core/api.client.js';

const updatePatient = vi.hoisted(() => vi.fn());
vi.mock('../../services/patients/patients.service.js', () => ({ updatePatient }));
const { default: EditPatientModal } = await import('./EditPatientModal.jsx');

const patient = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' };

function setup(props = {}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(<ToastProvider><EditPatientModal open patient={patient} onClose={onClose} onSaved={onSaved} {...props} /></ToastProvider>);
  return { onClose, onSaved };
}
const save = () => screen.getByRole('button', { name: /Save changes|Saving/ });
const field = (re) => screen.getByLabelText(re);

beforeEach(() => {
  updatePatient.mockReset();
});

describe('EditPatientModal', () => {
  it('opens prefilled, focused on the name, and shows the patient number', () => {
    setup();
    expect(screen.getByRole('dialog', { name: 'Edit patient details' })).toBeInTheDocument();
    expect(field(/Full name/)).toHaveValue('Mulu Alemu');
    expect(field(/Age/)).toHaveValue(34);
    expect(field(/Phone/)).toHaveValue('0911223344');
    expect(field(/Sex/)).toHaveValue('female');
    expect(field(/Full name/)).toHaveFocus();
    expect(screen.getByText(/P-000231/)).toBeInTheDocument();
  });

  it('keeps Save disabled until something changes', () => {
    setup();
    expect(save()).toBeDisabled();
    fireEvent.change(field(/Phone/), { target: { value: '0922334455' } });
    expect(save()).toBeEnabled();
    fireEvent.change(field(/Phone/), { target: { value: '0911223344' } });
    expect(save()).toBeDisabled();
  });

  it('sends only the changed fields, then reports the updated patient and closes', async () => {
    const updated = { ...patient, phone: '0922334455' };
    updatePatient.mockResolvedValue(updated);
    const { onClose, onSaved } = setup();
    fireEvent.change(field(/Phone/), { target: { value: '0922334455' } });
    fireEvent.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(updated));
    expect(updatePatient).toHaveBeenCalledWith(231, { phone: '0922334455' });
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('Patient updated.');
  });

  it('sends null for a cleared phone and can change name, age and sex together', async () => {
    updatePatient.mockResolvedValue(patient);
    setup();
    fireEvent.change(field(/Full name/), { target: { value: 'Mulu Alemu Bekele' } });
    fireEvent.change(field(/Age/), { target: { value: '35' } });
    fireEvent.change(field(/Phone/), { target: { value: '' } });
    fireEvent.change(field(/Sex/), { target: { value: '' } });
    fireEvent.click(save());
    await waitFor(() => expect(updatePatient).toHaveBeenCalled());
    expect(updatePatient).toHaveBeenCalledWith(231, { full_name: 'Mulu Alemu Bekele', age: 35, phone: null, sex: null });
  });

  it('will not let the age be cleared when there is no birth date', () => {
    setup();
    fireEvent.change(field(/Age/), { target: { value: '' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an age or a birth date.');
    expect(save()).toBeDisabled();
    fireEvent.change(field(/Birth date/), { target: { value: '1990-05-17' } });
    expect(save()).toBeEnabled();
  });

  it('blocks an invalid phone and sends nothing', () => {
    setup();
    fireEvent.change(field(/Phone/), { target: { value: '123' } });
    expect(screen.getByText('Enter a valid phone number.')).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(updatePatient).not.toHaveBeenCalled();
  });

  it('shows server errors on the right field and stays open', async () => {
    updatePatient.mockRejectedValue(new ApiError({ status: 400, message: 'Validation failed.', errors: [{ field: 'phone', message: 'Enter a valid phone number.' }] }));
    const { onClose, onSaved } = setup();
    fireEvent.change(field(/Phone/), { target: { value: '0922334455' } });
    fireEvent.click(save());
    expect(await screen.findByText('Enter a valid phone number.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(save()).toBeEnabled();
  });

  it('disables the form while saving', async () => {
    updatePatient.mockReturnValue(new Promise(() => {}));
    setup();
    fireEvent.change(field(/Phone/), { target: { value: '0922334455' } });
    fireEvent.click(save());
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(field(/Phone/)).toBeDisabled();
  });

  it('Cancel closes without a request', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(updatePatient).not.toHaveBeenCalled();
  });

  it('starts fresh each time it opens', () => {
    const { rerender } = render(<ToastProvider><EditPatientModal open patient={patient} onClose={() => {}} onSaved={() => {}} /></ToastProvider>);
    fireEvent.change(field(/Phone/), { target: { value: '0999999999' } });
    rerender(<ToastProvider><EditPatientModal open={false} patient={patient} onClose={() => {}} onSaved={() => {}} /></ToastProvider>);
    rerender(<ToastProvider><EditPatientModal open patient={patient} onClose={() => {}} onSaved={() => {}} /></ToastProvider>);
    expect(field(/Phone/)).toHaveValue('0911223344');
  });
});
