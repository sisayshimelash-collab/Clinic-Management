import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import NewPatientForm from './NewPatientForm.jsx';
import { AGE_OR_BIRTH, EMPTY_PATIENT } from '../../lib/patient-form.js';

const base = { values: EMPTY_PATIENT, onChange: () => {}, errors: {}, disabled: false };

describe('NewPatientForm', () => {
  it('shows the five fields and the one-of-two hint', () => {
    render(<NewPatientForm {...base} />);
    for (const label of [/Full name/, /Age \(years\)/, /Birth date/, /Phone/, /Sex/]) expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByText('Enter an age or a birth date. One of the two is required.')).toBeInTheDocument();
  });

  it('reports typing through onChange with the field name', () => {
    const onChange = vi.fn();
    render(<NewPatientForm {...base} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: 'Tigist Haile' } });
    fireEvent.change(screen.getByLabelText(/Age/), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText(/Sex/), { target: { value: 'female' } });
    expect(onChange).toHaveBeenCalledWith('full_name', 'Tigist Haile');
    expect(onChange).toHaveBeenCalledWith('age', '40');
    expect(onChange).toHaveBeenCalledWith('sex', 'female');
  });

  it('shows the age-or-birth-date rule in red as an alert and marks both fields', () => {
    render(<NewPatientForm {...base} errors={{ age: AGE_OR_BIRTH }} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(AGE_OR_BIRTH);
    expect(screen.getByLabelText(/Age/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Birth date/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Enter an age or a birth date. One of the two is required.')).toBeNull();
  });

  it('puts each error under its own field and links it for screen readers', () => {
    render(<NewPatientForm {...base} errors={{ full_name: 'Enter the patient name.', phone: 'Enter a valid phone number.', age: 'Age must be a whole number from 0 to 120.', birth_date: 'Birth date must be a real date.', sex: 'Choose female or male.' }} />);
    expect(screen.getByLabelText(/Full name/)).toHaveAccessibleDescription('Enter the patient name.');
    expect(screen.getByLabelText(/Phone/)).toHaveAccessibleDescription('Enter a valid phone number.');
    expect(screen.getByText('Age must be a whole number from 0 to 120.')).toBeInTheDocument();
    expect(screen.getByText('Birth date must be a real date.')).toBeInTheDocument();
    expect(screen.getByText('Choose female or male.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Phone/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('disables every field while saving', () => {
    render(<NewPatientForm {...base} disabled />);
    for (const label of [/Full name/, /Age/, /Birth date/, /Phone/, /Sex/]) expect(screen.getByLabelText(label)).toBeDisabled();
  });

  it('does not allow a future birth date in the date picker', () => {
    render(<NewPatientForm {...base} />);
    expect(screen.getByLabelText(/Birth date/)).toHaveAttribute('max', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
  });
});
