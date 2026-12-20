import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import VisitHistory from './VisitHistory.jsx';
import { clinicToday } from '../../lib/clinic-date.js';

const rec = (o = {}) => ({ has_notes: false, notes_excerpt: null, medicine_count: 0, lab_result_count: 0, attachment_count: 0, ...o });
const v = (id, visit_date, reason, o = {}) => ({ id, visit_date, queue_number: id, reason, status: 'completed', records: rec(), ...o });
const ok = (data) => ({ data, loading: false, error: null });

describe('VisitHistory', () => {
  it('lists visits in the order given with formatted dates and only the chips that have something', () => {
    render(<VisitHistory section={ok([
      v(2, '2026-10-02', 'Follow-up', { records: rec({ has_notes: true, medicine_count: 2, lab_result_count: 1, attachment_count: 3 }) }),
      v(1, '2026-06-11', 'Dizziness'),
    ])} selectedId={2} onSelect={() => {}} onRetry={() => {}} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('02 Oct 2026');
    expect(items[1]).toHaveTextContent('11 Jun 2026');
    expect(items[0]).toHaveTextContent('Notes');
    expect(items[0]).toHaveTextContent('Rx (2)');
    expect(items[0]).toHaveTextContent('Labs (1)');
    expect(items[0]).toHaveTextContent('Files (3)');
    expect(items[1]).not.toHaveTextContent(/Notes|Rx|Labs|Files/);
  });

  it('marks today and the selected entry, and reports the clicked visit', () => {
    const onSelect = vi.fn();
    render(<VisitHistory section={ok([v(5, clinicToday(), 'Chest pain', { status: 'in_consultation' }), v(4, '2026-01-01', 'Old')])} selectedId={5} onSelect={onSelect} onRetry={() => {}} />);
    expect(screen.getByText('· today')).toBeInTheDocument();
    const [first, second] = screen.getAllByRole('button');
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(second).not.toHaveAttribute('aria-current');
    fireEvent.click(second);
    expect(onSelect).toHaveBeenCalledWith(4);
  });

  it('says "No earlier visits" when empty', () => {
    render(<VisitHistory section={ok([])} onSelect={() => {}} onRetry={() => {}} />);
    expect(screen.getByText('No earlier visits')).toBeInTheDocument();
  });

  it('shows a skeleton while loading and a retry on error', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<VisitHistory section={{ data: null, loading: true, error: null }} onSelect={() => {}} onRetry={onRetry} />);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(<VisitHistory section={{ data: null, loading: false, error: { message: 'Cannot reach the server.' } }} onSelect={() => {}} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
