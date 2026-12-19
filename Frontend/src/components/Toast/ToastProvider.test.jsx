import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { ToastProvider, useToast } from './ToastProvider.jsx';

function Button() {
  const { show } = useToast();
  return <button onClick={() => show('Saved it')}>go</button>;
}

afterEach(() => vi.useRealTimers());

describe('ToastProvider', () => {
  it('shows a toast and removes it after about 3.5 seconds', () => {
    vi.useFakeTimers();
    render(<ToastProvider><Button /></ToastProvider>);
    fireEvent.click(screen.getByText('go'));
    expect(screen.getByRole('status')).toHaveTextContent('Saved it');
    act(() => vi.advanceTimersByTime(3400));
    expect(screen.queryByRole('status')).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('leaves no timers behind after unmount', () => {
    vi.useFakeTimers();
    const { unmount } = render(<ToastProvider><Button /></ToastProvider>);
    fireEvent.click(screen.getByText('go'));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
