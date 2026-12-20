import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

const searchPatients = vi.hoisted(() => vi.fn());
vi.mock('../../services/patients/patients.service.js', () => ({ searchPatients }));
const { default: PatientSearch } = await import('./PatientSearch.jsx');

const mulu = { id: 231, patient_number: 'P-000231', full_name: 'Mulu Alemu', phone: '0911223344', birth_date: null, age: 34, sex: 'female' };
const mulugeta = { id: 198, patient_number: 'P-000198', full_name: 'Mulugeta Bekele', phone: null, birth_date: null, age: 61, sex: 'male' };
const box = () => screen.getByRole('combobox');
const type = (text) => fireEvent.change(box(), { target: { value: text } });

beforeEach(() => {
  searchPatients.mockReset();
  searchPatients.mockResolvedValue([mulu, mulugeta]);
});

describe('PatientSearch', () => {
  it('sends no request for fewer than 2 characters', async () => {
    render(<PatientSearch onSelect={() => {}} />);
    type('m');
    type('  ');
    await new Promise((r) => setTimeout(r, 350));
    expect(searchPatients).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('waits 250 ms and sends one request for rapid typing', async () => {
    render(<PatientSearch onSelect={() => {}} />);
    type('mu');
    await new Promise((r) => setTimeout(r, 100));
    type('mul');
    await new Promise((r) => setTimeout(r, 100));
    type('mulu');
    expect(searchPatients).not.toHaveBeenCalled();
    await waitFor(() => expect(searchPatients).toHaveBeenCalledTimes(1), { timeout: 1000 });
    expect(searchPatients.mock.calls[0][0]).toBe('mulu');
    expect(await screen.findByText('Mulugeta Bekele')).toBeInTheDocument();
  });

  it('trims the text and shows name, number, phone, age and sex for each result', async () => {
    render(<PatientSearch onSelect={() => {}} />);
    type('  mulu ');
    await screen.findByRole('listbox');
    expect(searchPatients.mock.calls[0][0]).toBe('mulu');
    expect(screen.getByText('P-000231 · 0911 223 344 · 34 y · F')).toBeInTheDocument();
    expect(screen.getByText('P-000198 · 61 y · M')).toBeInTheDocument();
  });

  it('cancels the previous request and never lets a slow older answer win', async () => {
    const calls = [];
    searchPatients.mockImplementation((text, { signal }) => new Promise((resolve) => calls.push({ text, signal, resolve })));
    render(<PatientSearch onSelect={() => {}} />);
    type('mul');
    await waitFor(() => expect(calls).toHaveLength(1), { timeout: 1000 });
    type('mulu');
    await waitFor(() => expect(calls).toHaveLength(2), { timeout: 1000 });
    expect(calls[0].signal.aborted).toBe(true);
    await act(async () => { calls[1].resolve([mulu]); });
    expect(await screen.findByText('Mulu Alemu')).toBeInTheDocument();
    await act(async () => { calls[0].resolve([mulugeta]); }); // the old answer arrives late
    expect(screen.queryByText('Mulugeta Bekele')).toBeNull();
    expect(screen.getByText('Mulu Alemu')).toBeInTheDocument();
  });

  it('shows "No patient found" for an empty answer', async () => {
    searchPatients.mockResolvedValue([]);
    render(<PatientSearch onSelect={() => {}} />);
    type('zzzz');
    expect(await screen.findByText('No patient found. Add a new patient below.')).toBeInTheDocument();
  });

  it('shows an error when the search fails', async () => {
    searchPatients.mockRejectedValue(new Error('Cannot reach the server.'));
    render(<PatientSearch onSelect={() => {}} />);
    type('mulu');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not search');
  });

  it('shows at most 20 results', async () => {
    searchPatients.mockResolvedValue(Array.from({ length: 30 }, (_, i) => ({ ...mulu, id: i + 1, patient_number: `P-${i + 1}` })));
    render(<PatientSearch onSelect={() => {}} />);
    type('mulu');
    await screen.findByRole('listbox');
    expect(screen.getAllByRole('option')).toHaveLength(20);
  });

  it('selects with a click, and clears the box', async () => {
    const onSelect = vi.fn();
    render(<PatientSearch onSelect={onSelect} />);
    type('mulu');
    fireEvent.click(await screen.findByText('Mulu Alemu'));
    expect(onSelect).toHaveBeenCalledWith(mulu);
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('selects with the keyboard: Down, Down, Up, Enter', async () => {
    const onSelect = vi.fn();
    render(<PatientSearch onSelect={onSelect} />);
    type('mulu');
    await screen.findByRole('listbox');
    fireEvent.keyDown(box(), { key: 'Enter' }); // nothing highlighted yet: does nothing
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    fireEvent.keyDown(box(), { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    expect(box()).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1].id);
    fireEvent.keyDown(box(), { key: 'ArrowUp' });
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(mulu);
  });

  it('Escape clears the box and the results', async () => {
    render(<PatientSearch onSelect={() => {}} />);
    type('mulu');
    await screen.findByRole('listbox');
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('clears the results when the box is emptied', async () => {
    render(<PatientSearch onSelect={() => {}} />);
    type('mulu');
    await screen.findByRole('listbox');
    type('');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('aborts the request in flight and drops the timer when it unmounts', async () => {
    let signal;
    searchPatients.mockImplementation((text, opts) => { signal = opts.signal; return new Promise(() => {}); });
    const { unmount } = render(<PatientSearch onSelect={() => {}} />);
    type('mulu');
    await waitFor(() => expect(signal).toBeDefined(), { timeout: 1000 });
    unmount();
    expect(signal.aborted).toBe(true);

    searchPatients.mockClear();
    const second = render(<PatientSearch onSelect={() => {}} />);
    fireEvent.change(second.getByRole('combobox'), { target: { value: 'abc' } });
    second.unmount(); // before the 250 ms timer fires
    await new Promise((r) => setTimeout(r, 350));
    expect(searchPatients).not.toHaveBeenCalled();
  });

  it('starts focused and can be disabled', () => {
    const { rerender } = render(<PatientSearch onSelect={() => {}} />);
    expect(box()).toHaveFocus();
    rerender(<PatientSearch onSelect={() => {}} disabled />);
    expect(box()).toBeDisabled();
  });
});
