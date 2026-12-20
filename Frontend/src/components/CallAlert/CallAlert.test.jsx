import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const playAlert = vi.hoisted(() => vi.fn());
const isAudioBlocked = vi.hoisted(() => vi.fn());
const resumeAudio = vi.hoisted(() => vi.fn());
vi.mock('../../lib/alert-sound.js', () => ({ playAlert, isAudioBlocked, resumeAudio }));
const { default: CallAlert } = await import('./CallAlert.jsx');

const called = { id: 12, queue_number: 12, status: 'called', called_at: '2026-12-19T07:30:00Z', notified_at: null, patient: { full_name: 'Abebe Kebede' } };

beforeEach(() => {
  vi.useFakeTimers();
  playAlert.mockReset().mockReturnValue(true);
  isAudioBlocked.mockReset().mockReturnValue(false);
  resumeAudio.mockReset().mockResolvedValue(true);
});
afterEach(() => vi.useRealTimers());

describe('CallAlert', () => {
  it('shows the banner for an unnotified called visit on the very first render', () => {
    render(<CallAlert visit={called} onNotified={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Doctor is calling #12 Abebe Kebede');
    expect(screen.getByRole('button', { name: 'Patient Notified' })).toBeEnabled();
  });

  it('shows nothing when there is no pending call', () => {
    const { container, rerender } = render(<CallAlert visit={called} onNotified={() => {}} />);
    rerender(<CallAlert visit={null} onNotified={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('beeps at once, then every 10 seconds, and stops when the call is acknowledged', () => {
    const { rerender } = render(<CallAlert visit={called} onNotified={() => {}} />);
    expect(playAlert).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(9_999));
    expect(playAlert).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1));
    expect(playAlert).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(10_000));
    expect(playAlert).toHaveBeenCalledTimes(3);
    rerender(<CallAlert visit={null} onNotified={() => {}} />);
    act(() => vi.advanceTimersByTime(60_000));
    expect(playAlert).toHaveBeenCalledTimes(3);
  });

  it('is silent while muted but still shows the banner, and beeps again when unmuted', () => {
    const { rerender } = render(<CallAlert visit={called} muted onNotified={() => {}} />);
    act(() => vi.advanceTimersByTime(30_000));
    expect(playAlert).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(<CallAlert visit={called} muted={false} onNotified={() => {}} />);
    expect(playAlert).toHaveBeenCalledTimes(1);
  });

  it('beeps again when the doctor recalls the same patient (new called_at)', () => {
    const { rerender } = render(<CallAlert visit={called} onNotified={() => {}} />);
    rerender(<CallAlert visit={{ ...called, called_at: '2026-12-19T07:40:00Z' }} onNotified={() => {}} />);
    expect(playAlert).toHaveBeenCalledTimes(2);
  });

  it('does not restart the beep for an unrelated re-render of the same call', () => {
    const { rerender } = render(<CallAlert visit={called} onNotified={() => {}} />);
    rerender(<CallAlert visit={{ ...called, reason: 'x' }} busy onNotified={() => {}} />);
    expect(playAlert).toHaveBeenCalledTimes(1);
  });

  it('asks for a click when the browser blocks sound, and plays after it', async () => {
    playAlert.mockReturnValueOnce(false);
    isAudioBlocked.mockReturnValue(true);
    render(<CallAlert visit={called} onNotified={() => {}} />);
    const enable = screen.getByRole('button', { name: 'Click here to enable sound' });
    playAlert.mockReturnValue(true);
    isAudioBlocked.mockReturnValue(false);
    await act(async () => { fireEvent.click(enable); });
    expect(resumeAudio).toHaveBeenCalled();
    expect(playAlert).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Click here to enable sound' })).toBeNull();
  });

  it('a click anywhere on the page unlocks the sound line', async () => {
    playAlert.mockReturnValue(false);
    isAudioBlocked.mockReturnValue(true);
    render(<CallAlert visit={called} onNotified={() => {}} />);
    expect(screen.getByText('Click here to enable sound')).toBeInTheDocument();
    await act(async () => { window.dispatchEvent(new Event('pointerdown')); });
    expect(resumeAudio).toHaveBeenCalled();
    expect(screen.queryByText('Click here to enable sound')).toBeNull();
  });

  it('hides the enable line while muted', () => {
    playAlert.mockReturnValue(false);
    isAudioBlocked.mockReturnValue(true);
    render(<CallAlert visit={called} muted onNotified={() => {}} />);
    expect(screen.queryByText('Click here to enable sound')).toBeNull();
  });

  it('calls onNotified with the visit, and disables the button while busy or offline', () => {
    const onNotified = vi.fn();
    const { rerender } = render(<CallAlert visit={called} onNotified={onNotified} />);
    fireEvent.click(screen.getByRole('button', { name: 'Patient Notified' }));
    expect(onNotified).toHaveBeenCalledWith(called);
    rerender(<CallAlert visit={called} busy onNotified={onNotified} />);
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    rerender(<CallAlert visit={called} disabled onNotified={onNotified} />);
    expect(screen.getByRole('button', { name: 'Patient Notified' })).toBeDisabled();
  });

  it('removes its timer and listener when it unmounts', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<CallAlert visit={called} onNotified={() => {}} />);
    unmount();
    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    act(() => vi.advanceTimersByTime(60_000));
    expect(playAlert).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    remove.mockRestore();
  });
});
