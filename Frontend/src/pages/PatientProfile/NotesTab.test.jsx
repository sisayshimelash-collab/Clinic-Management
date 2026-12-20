import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { clinicToday } from '../../lib/clinic-date.js';
import { ApiError } from '../../services/core/api.client.js';

const svc = vi.hoisted(() => ({ getVisitNotes: vi.fn(), saveVisitNotes: vi.fn() }));
vi.mock('../../services/medical/medical.service.js', () => svc);
const { default: NotesTab } = await import('./NotesTab.jsx');

const today = clinicToday();
const visit = (o = {}) => ({ id: 30, visit_date: today, status: 'in_consultation', ...o });
const notes = (o = {}) => ({ visit_id: 30, symptoms: '', findings: '', advice: '', updated_at: null, ...o });
const flushRef = { current: null };
const draw = (v = visit(), props = {}) => render(<NotesTab visit={v} connected flushRef={flushRef} {...props} />);
const box = (label) => screen.findByLabelText(label);
const type = async (label, value) => fireEvent.change(await box(label), { target: { value } });

beforeEach(() => {
  svc.getVisitNotes.mockReset();
  svc.saveVisitNotes.mockReset();
  svc.getVisitNotes.mockResolvedValue(notes());
  svc.saveVisitNotes.mockImplementation(async (id, v) => ({ visit_id: id, ...v, updated_at: '2026-12-20T07:51:00.000Z' }));
  flushRef.current = null;
});

describe('NotesTab: loading and modes', () => {
  it('shows a skeleton, then the saved text and "Saved 10:51" (clinic time)', async () => {
    svc.getVisitNotes.mockResolvedValue(notes({ symptoms: 'Chest tightness.', findings: 'BP 150/95.', updated_at: '2026-12-20T07:51:00.000Z' }));
    draw();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(await box('Symptoms')).toHaveValue('Chest tightness.');
    expect(await box('Findings')).toHaveValue('BP 150/95.');
    expect(await box('Advice')).toHaveValue('');
    expect(screen.getByText('Saved 10:51')).toBeInTheDocument();
    expect(screen.getByText('Visit notes · today')).toBeInTheDocument();
    expect(svc.getVisitNotes).toHaveBeenCalledWith(30);
  });

  it('a visit with no notes yet says they save automatically', async () => {
    draw();
    await box('Symptoms');
    expect(screen.getByText('Notes save automatically')).toBeInTheDocument();
  });

  it('a failed load shows the error with Try again and no text boxes', async () => {
    svc.getVisitNotes.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Something went wrong.' }));
    draw();
    expect(await screen.findByText('Could not load the notes')).toBeInTheDocument();
    expect(screen.queryByLabelText('Symptoms')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await box('Symptoms')).toBeInTheDocument();
  });

  it('an earlier visit is read-only, dated, and never saves', async () => {
    svc.getVisitNotes.mockResolvedValue(notes({ visit_id: 12, symptoms: 'Old text', updated_at: '2026-10-02T07:00:00.000Z' }));
    draw(visit({ id: 12, visit_date: '2026-10-02', status: 'completed' }));
    const symptoms = await box('Symptoms');
    expect(symptoms).toHaveAttribute('readonly');
    expect(symptoms).toHaveValue('Old text');
    expect(screen.getByText('Visit notes · 02 Oct 2026')).toBeInTheDocument();
    expect(screen.getByText('Read only')).toBeInTheDocument();
    fireEvent.change(symptoms, { target: { value: 'edited' } });
    fireEvent.blur(symptoms);
    expect(svc.saveVisitNotes).not.toHaveBeenCalled();
  });

  it('a called visit asks to start the consultation and the button starts it', async () => {
    const onStart = vi.fn();
    draw(visit({ status: 'called' }), { onStart });
    expect(screen.getByText('Start the consultation to write notes')).toBeInTheDocument();
    expect(screen.queryByLabelText('Symptoms')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start consultation' }));
    expect(onStart).toHaveBeenCalled();
  });

  it('no visit, and a visit that never started', () => {
    const { rerender } = render(<NotesTab visit={null} connected flushRef={flushRef} />);
    expect(screen.getByText('No visit selected')).toBeInTheDocument();
    rerender(<NotesTab visit={visit({ status: 'skipped' })} connected flushRef={flushRef} />);
    expect(screen.getByText('No notes for this visit')).toBeInTheDocument();
  });

  it('moving from called to in consultation opens the boxes', async () => {
    const { rerender } = draw(visit({ status: 'called' }));
    rerender(<NotesTab visit={visit({ status: 'in_consultation' })} connected flushRef={flushRef} />);
    expect(await box('Symptoms')).toBeEnabled();
  });
});

describe('NotesTab: saving', () => {
  it('blur saves at once, exactly as typed, and the indicator ends at Saved', async () => {
    draw();
    await type('Symptoms', '  two spaces\nsecond line ');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    fireEvent.blur(await box('Symptoms'));
    expect(svc.saveVisitNotes).toHaveBeenCalledWith(30, { symptoms: '  two spaces\nsecond line ', findings: '', advice: '' });
    expect(await screen.findByText(/^Saved \d\d:\d\d$/)).toBeInTheDocument();
  });

  it('saves after the pause: Unsaved changes, Saving…, Saved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let finish;
      svc.saveVisitNotes.mockReturnValueOnce(new Promise((r) => { finish = r; }));
      draw();
      await type('Findings', 'BP 150/95');
      expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
      await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
      expect(screen.getByText('Saving…')).toBeInTheDocument();
      await act(async () => { finish({ updated_at: '2026-12-20T07:51:00.000Z' }); });
      expect(screen.getByText('Saved 10:51')).toBeInTheDocument();
      expect(svc.saveVisitNotes).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('clearing every box is an ordinary save (FR-22)', async () => {
    svc.getVisitNotes.mockResolvedValue(notes({ symptoms: 'x', updated_at: '2026-12-20T07:00:00.000Z' }));
    draw();
    await type('Symptoms', '');
    fireEvent.blur(await box('Symptoms'));
    expect(svc.saveVisitNotes).toHaveBeenCalledWith(30, { symptoms: '', findings: '', advice: '' });
  });

  it('a failed save keeps the text, says "Not saved" with Retry, and Retry works', async () => {
    svc.saveVisitNotes.mockRejectedValueOnce(new ApiError({ status: 500, message: 'Something went wrong.' }));
    draw();
    await type('Symptoms', 'keep me');
    fireEvent.blur(await box('Symptoms'));
    expect(await screen.findByText('Not saved')).toBeInTheDocument();
    expect(await box('Symptoms')).toHaveValue('keep me');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/^Saved/)).toBeInTheDocument();
    expect(svc.saveVisitNotes).toHaveBeenCalledTimes(2);
  });

  it('a 409 shows the server message', async () => {
    svc.saveVisitNotes.mockRejectedValue(new ApiError({ status: 409, message: 'Notes can be written once the consultation has started.' }));
    draw();
    await type('Symptoms', 'x');
    fireEvent.blur(await box('Symptoms'));
    expect(await screen.findByText('Notes can be written once the consultation has started.')).toBeInTheDocument();
  });

  it('offline: the text stays, nothing is sent, and it saves when the connection returns', async () => {
    const { rerender } = draw(visit(), { connected: false });
    await type('Symptoms', 'typed offline');
    fireEvent.blur(await box('Symptoms'));
    expect(screen.getByText('Not saved: offline')).toBeInTheDocument();
    expect(svc.saveVisitNotes).not.toHaveBeenCalled();
    rerender(<NotesTab visit={visit()} connected flushRef={flushRef} />);
    await waitFor(() => expect(svc.saveVisitNotes).toHaveBeenCalledWith(30, { symptoms: 'typed offline', findings: '', advice: '' }));
    expect(await screen.findByText(/^Saved/)).toBeInTheDocument();
    expect(await box('Symptoms')).toHaveValue('typed offline');
  });

  it('exposes flush for the page: true when saved, false when the save failed', async () => {
    draw();
    await type('Symptoms', 'x');
    let ok;
    await act(async () => { ok = await flushRef.current(); });
    expect(ok).toBe(true);
    svc.saveVisitNotes.mockRejectedValue(new ApiError({ status: 500, message: 'x' }));
    await type('Symptoms', 'xy');
    await act(async () => { ok = await flushRef.current(); });
    expect(ok).toBe(false);
  });
});

describe('NotesTab: details', () => {
  it('asks before closing only while something is unsaved', async () => {
    draw();
    await box('Symptoms');
    const closes = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(closes()).toBe(false);
    await type('Symptoms', 'x');
    expect(closes()).toBe(true);
    fireEvent.blur(await box('Symptoms'));
    await screen.findByText(/^Saved/);
    expect(closes()).toBe(false);
  });

  it('limits to 5000 characters and shows a counter from 4500', async () => {
    draw();
    const symptoms = await box('Symptoms');
    expect(symptoms).toHaveAttribute('maxlength', '5000');
    expect(screen.queryByText(/\/5000/)).toBeNull();
    fireEvent.change(symptoms, { target: { value: 'a'.repeat(4500) } });
    expect(screen.getByText('4500/5000')).toBeInTheDocument();
  });

  it('keeps notes out of storage and the console', async () => {
    const spies = ['log', 'warn', 'error', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    draw();
    await type('Symptoms', 'SECRET-DIAGNOSIS');
    fireEvent.blur(await box('Symptoms'));
    await screen.findByText(/^Saved/);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('SECRET-DIAGNOSIS');
    expect(location.href).not.toContain('SECRET');
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
    spies.forEach((s) => s.mockRestore());
  });

  it('switching to another visit shows the new visit\'s notes, not the old ones', async () => {
    svc.getVisitNotes.mockImplementation(async (id) => notes({ visit_id: id, symptoms: `notes of ${id}` }));
    const { rerender } = draw(visit({ id: 30 }));
    expect(await box('Symptoms')).toHaveValue('notes of 30');
    rerender(<NotesTab visit={visit({ id: 31 })} connected flushRef={flushRef} />);
    await waitFor(() => expect(screen.getByLabelText('Symptoms')).toHaveValue('notes of 31'));
  });
});

afterEach(() => {
  vi.useRealTimers();
});
