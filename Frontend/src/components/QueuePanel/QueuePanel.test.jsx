import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import QueuePanel from './QueuePanel.jsx';

const patient = (name) => ({ id: 1, patient_number: 'P-000001', full_name: name });
const visit = (n, status, extra = {}) => ({ id: n, queue_number: n, status, reason: `reason ${n}`, notified_at: null, patient: patient(`Patient ${n}`), ...extra });
const visits = [visit(1, 'completed'), visit(2, 'called'), visit(3, 'waiting'), visit(4, 'waiting'), visit(5, 'in_consultation'), visit(6, 'skipped'), visit(7, 'cancelled'), visit(8, 'called', { notified_at: '2026-12-19T08:00:00Z' })];

function setup(props = {}) {
  const handlers = { onRetry: vi.fn(), onRegister: vi.fn(), onCard: vi.fn(), onCancel: vi.fn().mockResolvedValue(), onNotified: vi.fn() };
  render(<QueuePanel visits={visits} loading={false} error={null} {...handlers} {...props} />);
  return handlers;
}
const row = (n) => screen.getByText(`Patient ${n}`).closest('tr');

describe('QueuePanel rows', () => {
  it('shows number, patient, reason and status, sorted as given', () => {
    setup();
    expect(within(row(3)).getByText('3')).toBeInTheDocument();
    expect(within(row(3)).getByText('reason 3')).toBeInTheDocument();
    expect(within(row(3)).getByText('Waiting')).toBeInTheDocument();
    expect(screen.getByText('8 visits · 2 waiting')).toBeInTheDocument();
  });

  it('offers Cancel only on waiting rows', () => {
    setup();
    for (const n of [1, 2, 5, 6, 7, 8]) expect(within(row(n)).queryByRole('button', { name: 'Cancel' })).toBeNull();
    for (const n of [3, 4]) expect(within(row(n)).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('offers Card on every row', () => {
    const { onCard } = setup();
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) expect(within(row(n)).getByRole('button', { name: 'Card' })).toBeInTheDocument();
    fireEvent.click(within(row(7)).getByRole('button', { name: 'Card' }));
    expect(onCard).toHaveBeenCalledWith(visits[6]);
  });

  it('offers Notified and an amber row only for a called visit that is not yet notified', () => {
    const { onNotified } = setup();
    expect(within(row(2)).getByRole('button', { name: 'Notified' })).toBeInTheDocument();
    expect(row(2).className).toContain('bg-amber-50');
    expect(within(row(8)).queryByRole('button', { name: 'Notified' })).toBeNull();
    expect(row(8).className).not.toContain('bg-amber-50');
    expect(within(row(8)).getByText('notified')).toBeInTheDocument();
    fireEvent.click(within(row(2)).getByRole('button', { name: 'Notified' }));
    expect(onNotified).toHaveBeenCalledWith(visits[1]);
  });

  it('disables Cancel and Notified while offline, and Notified while that visit is saving', () => {
    const { rerender } = render(<QueuePanel visits={visits} loading={false} error={null} offline onCard={() => {}} onCancel={() => {}} onNotified={() => {}} />);
    expect(within(row(3)).getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(within(row(2)).getByRole('button', { name: 'Notified' })).toBeDisabled();
    expect(within(row(2)).getByRole('button', { name: 'Card' })).toBeEnabled();
    rerender(<QueuePanel visits={visits} loading={false} error={null} notifyingId={2} onCard={() => {}} onCancel={() => {}} onNotified={() => {}} />);
    expect(within(row(2)).getByRole('button', { name: 'Notified' })).toBeDisabled();
    expect(within(row(3)).getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});

describe('QueuePanel filters', () => {
  it('shows counts and filters All, Waiting, Active, Done', () => {
    setup();
    const chip = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
    expect(chip('All')).toHaveTextContent('8');
    expect(chip('Waiting')).toHaveTextContent('2');
    expect(chip('Active')).toHaveTextContent('3'); // called x2 + in consultation
    expect(chip('Done')).toHaveTextContent('3'); // completed + skipped + cancelled
    expect(chip('All')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(chip('Waiting'));
    expect(chip('Waiting')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('All')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + 2
    fireEvent.click(chip('Active'));
    expect([...screen.getAllByRole('row')].slice(1).map((r) => r.querySelector('td').textContent)).toEqual(['2', '5', '8']);
    fireEvent.click(chip('Done'));
    expect([...screen.getAllByRole('row')].slice(1).map((r) => r.querySelector('td').textContent)).toEqual(['1', '6', '7']);
  });

  it('says so when a filter has no visits', () => {
    setup({ visits: [visit(1, 'waiting')] });
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    expect(screen.getByText('No visits in this filter.')).toBeInTheDocument();
  });
});

describe('QueuePanel cancel confirmation', () => {
  it('asks first, cancels only on confirm, then closes', async () => {
    const { onCancel } = setup();
    fireEvent.click(within(row(4)).getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Cancel visit #4 Patient 4?');
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel visit' }));
    await waitFor(() => expect(onCancel).toHaveBeenCalledWith(visits[3]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('Keep closes without cancelling', () => {
    const { onCancel } = setup();
    fireEvent.click(within(row(3)).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('keeps the dialog open with the server message when cancelling fails', async () => {
    const onCancel = vi.fn().mockRejectedValue(new Error('Only a waiting visit can be cancelled.'));
    setup({ onCancel });
    fireEvent.click(within(row(3)).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel visit' }));
    expect(await screen.findByText('Only a waiting visit can be cancelled.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel visit' })).toBeEnabled();
  });

  it('cannot be confirmed twice while the request runs', async () => {
    const onCancel = vi.fn(() => new Promise(() => {}));
    setup({ onCancel });
    fireEvent.click(within(row(3)).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel visit' }));
    expect(await screen.findByRole('button', { name: 'Cancelling…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Keep' })).toBeDisabled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('QueuePanel states', () => {
  it('shows skeleton rows while loading, with no counts', () => {
    setup({ loading: true, visits: [] });
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows the empty state with a Register a visit button', () => {
    const { onRegister } = setup({ visits: [] });
    expect(screen.getByText('No visits yet today')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Register a visit' }));
    expect(onRegister).toHaveBeenCalled();
  });

  it('shows the error state with Try again', () => {
    const { onRetry } = setup({ error: 'Cannot reach the server.', visits: [] });
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the queue');
    expect(screen.getByText('Cannot reach the server.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});
