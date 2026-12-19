import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';

const getClinic = vi.hoisted(() => vi.fn());
vi.mock('../../services/clinic/clinic.service.js', () => ({ getClinic }));
const { default: IdCardDialog, printCard } = await import('./IdCardDialog.jsx');
const { clearClinicCache } = await import('../../hooks/useClinic.js');

const clinic = { name: 'Wollo Shine Dermatology Center', address: 'Dessie, near the bus station', phone: '0943202300' };
const patient = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu' };

beforeEach(() => {
  clearClinicCache();
  getClinic.mockReset();
  getClinic.mockResolvedValue(clinic);
  window.print = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe('IdCardDialog', () => {
  it('shows the card with the clinic details loaded from the server', async () => {
    render(<IdCardDialog open onClose={() => {}} patient={patient} queueNumber={16} />);
    expect(await screen.findByText('Wollo Shine Dermatology Center')).toBeInTheDocument();
    expect(screen.getByText('P-000231', { selector: '#idCard *' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Patient ID card' })).toBeInTheDocument();
  });

  it('shows the queue number beside the card but not inside it', async () => {
    render(<IdCardDialog open onClose={() => {}} patient={patient} queueNumber={16} />);
    await screen.findByText('Wollo Shine Dermatology Center');
    const strip = screen.getByText('16');
    expect(strip).toBeInTheDocument();
    expect(document.getElementById('idCard').contains(strip)).toBe(false);
    expect(strip.closest('.no-print')).not.toBeNull(); // hidden when printing
  });

  it('hides the strip when there is no queue number and accepts a custom title', async () => {
    render(<IdCardDialog open onClose={() => {}} patient={patient} title="Visit registered" />);
    await screen.findByText('Wollo Shine Dermatology Center');
    expect(screen.queryByText(/Queue number today/)).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Visit registered' })).toBeInTheDocument();
  });

  it('disables Print while the clinic details load, and enables it afterwards', async () => {
    let finish;
    getClinic.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    render(<IdCardDialog open onClose={() => {}} patient={patient} />);
    expect(screen.getByRole('button', { name: /Print ID card/ })).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Loading clinic details' })).toBeInTheDocument();
    finish(clinic);
    await waitFor(() => expect(screen.getByRole('button', { name: /Print ID card/ })).toBeEnabled());
  });

  it('shows an error with Try again, keeps Print disabled, and recovers', async () => {
    getClinic.mockRejectedValueOnce(new Error('Cannot reach the server.'));
    render(<IdCardDialog open onClose={() => {}} patient={patient} />);
    expect(await screen.findByText('Could not load clinic details.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print ID card/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Wollo Shine Dermatology Center')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Print ID card/ })).toBeEnabled();
  });

  it('Done and Escape close the dialog without printing', async () => {
    const onClose = vi.fn();
    render(<IdCardDialog open onClose={onClose} patient={patient} />);
    await screen.findByText('Wollo Shine Dermatology Center');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('modal-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(window.print).not.toHaveBeenCalled();
  });

  it('returns focus to the button that opened it', async () => {
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Card</button>
          <IdCardDialog open={open} onClose={() => setOpen(false)} patient={patient} />
        </>
      );
    }
    render(<Harness />);
    const opener = screen.getByText('Card');
    opener.focus();
    fireEvent.click(opener);
    await screen.findByText('Wollo Shine Dermatology Center');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
  });

  it('prints once, and leaves the page as it was', async () => {
    render(<IdCardDialog open onClose={() => {}} patient={patient} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Print ID card/ })).toBeEnabled());
    const stylesBefore = document.head.querySelectorAll('style').length;
    let during;
    window.print = vi.fn(() => {
      during = {
        bodyClass: document.body.classList.contains('print-card'),
        pageRule: [...document.head.querySelectorAll('style')].some((s) => s.textContent.includes('size: 85.6mm 54mm')),
      };
    });
    fireEvent.click(screen.getByRole('button', { name: /Print ID card/ }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(during).toEqual({ bodyClass: true, pageRule: true });
    expect(document.body.classList.contains('print-card')).toBe(false);
    expect(document.head.querySelectorAll('style').length).toBe(stylesBefore);
  });

  it('shows nothing without a patient or when closed', () => {
    const { rerender } = render(<IdCardDialog open={false} onClose={() => {}} patient={patient} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<IdCardDialog open onClose={() => {}} patient={null} />);
    expect(within(screen.getByRole('dialog')).queryByText('Done')).toBeNull();
  });
});

describe('printCard', () => {
  it('cleans up even when printing throws', () => {
    window.print = vi.fn(() => { throw new Error('blocked'); });
    expect(() => printCard()).toThrow('blocked');
    expect(document.body.classList.contains('print-card')).toBe(false);
    expect([...document.head.querySelectorAll('style')].some((s) => s.textContent.includes('85.6mm'))).toBe(false);
  });
});
