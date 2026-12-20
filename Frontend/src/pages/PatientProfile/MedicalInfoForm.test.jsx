import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ApiError } from '../../services/core/api.client.js';

const save = vi.hoisted(() => vi.fn());
vi.mock('../../services/medical/medical.service.js', () => ({ saveMedicalInfo: save }));
const { default: MedicalInfoForm } = await import('./MedicalInfoForm.jsx');

const initial = { blood_type: 'O+', allergies: ['Penicillin'], chronic_conditions: [] };
const setup = (props = {}) => {
  const onSaved = vi.fn();
  const onCancel = vi.fn();
  render(<MedicalInfoForm patientId={9} initial={initial} canSave onSaved={onSaved} onCancel={onCancel} {...props} />);
  return { onSaved, onCancel };
};
const box = (label) => screen.getByLabelText(label);
const type = (label, value) => fireEvent.change(box(label), { target: { value } });
const enter = (label) => fireEvent.keyDown(box(label), { key: 'Enter' });

beforeEach(() => {
  save.mockReset();
});

describe('MedicalInfoForm', () => {
  it('starts from the saved values', () => {
    setup();
    expect(box('Blood type')).toHaveValue('O+');
    expect(screen.getByText('Penicillin')).toBeInTheDocument();
  });

  it('adds a chip with Enter or a comma, ignores blanks and repeats', () => {
    setup();
    type('Allergies', 'Sulfa drugs');
    enter('Allergies');
    type('Allergies', 'Nuts,');
    type('Allergies', 'penicillin');
    enter('Allergies');
    type('Allergies', '   ');
    enter('Allergies');
    expect(screen.getByText('Sulfa drugs')).toBeInTheDocument();
    expect(screen.getByText('Nuts')).toBeInTheDocument();
    expect(screen.getAllByText(/penicillin/i)).toHaveLength(1);
  });

  it('removes a chip with its button, and the last one with Backspace on an empty box', () => {
    setup({ initial: { ...initial, allergies: ['A', 'B', 'C'] } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove B' }));
    expect(screen.queryByText('B')).toBeNull();
    fireEvent.keyDown(box('Allergies'), { key: 'Backspace' });
    expect(screen.queryByText('C')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('limits an item to 60 characters and the list to 20 items', () => {
    setup({ initial: { ...initial, allergies: Array.from({ length: 19 }, (_, i) => `a${i}`) } });
    expect(box('Allergies')).toHaveAttribute('maxlength', '60');
    type('Allergies', 'last');
    enter('Allergies');
    expect(screen.getByText('last')).toBeInTheDocument();
    expect(box('Allergies')).toBeDisabled();
    expect(box('Allergies')).toHaveAttribute('placeholder', 'Up to 20 items');
  });

  it('keeps text typed but not yet entered when Save is pressed', async () => {
    save.mockResolvedValue({ ...initial });
    setup();
    type('Chronic conditions', 'Asthma');
    fireEvent.blur(box('Chronic conditions'));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith(9, { blood_type: 'O+', allergies: ['Penicillin'], chronic_conditions: ['Asthma'] });
  });

  it('sends null for "Not recorded" and hands back what the server returned, not what was typed', async () => {
    save.mockResolvedValue({ patient_id: 9, blood_type: null, allergies: ['Server list'], chronic_conditions: [], updated_at: 'x' });
    const { onSaved } = setup();
    fireEvent.change(box('Blood type'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(save.mock.calls[0][1].blood_type).toBeNull();
    expect(onSaved.mock.calls[0][0].allergies).toEqual(['Server list']);
  });

  it('shows a server field error under the field and keeps the form open', async () => {
    save.mockRejectedValue(new ApiError({ status: 400, message: 'Validation failed.', errors: [{ field: 'allergies', message: 'Enter up to 20 items.' }] }));
    const { onSaved } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter up to 20 items.')).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('shows a general message for other failures', async () => {
    save.mockRejectedValue(new ApiError({ status: 0, message: 'Cannot reach the server.' }));
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server.');
  });

  it('disables Save while offline, and Cancel discards', () => {
    const { onCancel } = setup({ canSave: false });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('sends one request on a double click', async () => {
    let done;
    save.mockReturnValue(new Promise((r) => { done = r; }));
    setup();
    const b = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(b);
    fireEvent.click(b);
    expect(save).toHaveBeenCalledTimes(1);
    done({ ...initial });
  });
});
