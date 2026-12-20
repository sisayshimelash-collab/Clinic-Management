import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMute } from './useMute.js';

beforeEach(() => localStorage.clear());

describe('useMute', () => {
  it('starts with sound on', () => {
    expect(renderHook(() => useMute()).result.current.muted).toBe(false);
  });
  it('toggles and remembers the choice in clinic.muted', () => {
    const { result, unmount } = renderHook(() => useMute());
    act(() => result.current.toggle());
    expect(result.current.muted).toBe(true);
    expect(localStorage.getItem('clinic.muted')).toBe('1');
    unmount();
    expect(renderHook(() => useMute()).result.current.muted).toBe(true);
    const again = renderHook(() => useMute());
    act(() => again.result.current.toggle());
    expect(again.result.current.muted).toBe(false);
    expect(localStorage.getItem('clinic.muted')).toBe('0');
  });
});
