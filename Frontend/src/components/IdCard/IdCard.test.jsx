import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import IdCard from './IdCard.jsx';

const clinic = { name: 'Wollo Shine Dermatology Center', address: 'Dessie, near the bus station and Total gas station', phone: '0943202300' };
const patient = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', age: 34, sex: 'female' };

describe('IdCard', () => {
  it('shows the patient number, name, clinic name, address and phone', () => {
    render(<IdCard clinic={clinic} patient={patient} />);
    expect(screen.getByText('P-000231')).toBeInTheDocument();
    expect(screen.getByText('Mulu Alemu')).toBeInTheDocument();
    expect(screen.getByText('Wollo Shine Dermatology Center')).toBeInTheDocument();
    expect(screen.getByText('Dessie, near the bus station and Total gas station')).toBeInTheDocument();
    expect(screen.getByText('0943 202 300')).toBeInTheDocument();
  });

  it('shows only the details meant for the card (no age, patient phone or sex)', () => {
    render(<IdCard clinic={clinic} patient={patient} />);
    const card = document.getElementById('idCard');
    expect(card.textContent).not.toMatch(/0911223344|34|female|Fever/);
  });

  it('has no queue number inside the card element', () => {
    render(
      <div>
        <p data-testid="strip">Queue number today 16</p>
        <IdCard clinic={clinic} patient={patient} />
      </div>,
    );
    const card = document.getElementById('idCard');
    expect(within(card).queryByText(/queue/i)).toBeNull();
    expect(card.textContent).not.toMatch(/\b16\b/);
  });

  it('shows placeholders, not clinic text, while loading', () => {
    render(<IdCard clinic={null} loading patient={patient} />);
    expect(screen.getByRole('status', { name: 'Loading clinic details' })).toBeInTheDocument();
    expect(screen.getByText('P-000231')).toBeInTheDocument();
  });

  it('limits a long name to two lines and lets it wrap', () => {
    render(<IdCard clinic={clinic} patient={{ ...patient, full_name: 'A'.repeat(60) }} />);
    const name = screen.getByText('A'.repeat(60));
    expect(name.className).toMatch(/line-clamp-2/);
    expect(name.className).toMatch(/break-words/);
  });

  it('is the id used by the print rules', () => {
    render(<IdCard clinic={clinic} patient={patient} />);
    expect(document.getElementById('idCard')).not.toBeNull();
  });
});
