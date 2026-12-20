import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';

const getClinic = vi.hoisted(() => vi.fn());
vi.mock('../services/clinic/clinic.service.js', () => ({ getClinic }));
const { useClinic, clearClinicCache } = await import('./useClinic.js');

const clinic = { name: 'Wollo Shine Dermatology Center', address: 'Dessie', phone: '0943202300' };

beforeEach(() => {
  clearClinicCache();
  getClinic.mockReset();
});

describe('useClinic', () => {
  it('loads the clinic details', async () => {
    getClinic.mockResolvedValue(clinic);
    const { result } = renderHook(() => useClinic());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.clinic).toEqual(clinic);
    expect(result.current.error).toBeNull();
  });

  it('asks the server once per session, even for several components', async () => {
    getClinic.mockResolvedValue(clinic);
    const a = renderHook(() => useClinic());
    const b = renderHook(() => useClinic());
    await waitFor(() => expect(a.result.current.clinic).toEqual(clinic));
    await waitFor(() => expect(b.result.current.clinic).toEqual(clinic));
    const c = renderHook(() => useClinic());
    expect(c.result.current.clinic).toEqual(clinic);
    expect(c.result.current.loading).toBe(false);
    expect(getClinic).toHaveBeenCalledTimes(1);
  });

  it('reports an error, does not cache it, and retries', async () => {
    getClinic.mockRejectedValueOnce(new Error('Cannot reach the server.'));
    const { result } = renderHook(() => useClinic());
    await waitFor(() => expect(result.current.error).toBe('Cannot reach the server.'));
    expect(result.current.clinic).toBeNull();
    getClinic.mockResolvedValue(clinic);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.clinic).toEqual(clinic));
    expect(result.current.error).toBeNull();
    expect(getClinic).toHaveBeenCalledTimes(2);
  });

  it('forgets the details after clearClinicCache (logout)', async () => {
    getClinic.mockResolvedValue(clinic);
    const first = renderHook(() => useClinic());
    await waitFor(() => expect(first.result.current.clinic).toEqual(clinic));
    clearClinicCache();
    getClinic.mockResolvedValue({ ...clinic, name: 'Changed Name' });
    const second = renderHook(() => useClinic());
    await waitFor(() => expect(second.result.current.clinic.name).toBe('Changed Name'));
    expect(getClinic).toHaveBeenCalledTimes(2);
  });
});
