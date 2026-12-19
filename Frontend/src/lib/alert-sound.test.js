import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isAudioBlocked, playAlert, resetAudioForTests, resumeAudio } from './alert-sound.js';

function fakeContext(state) {
  const made = { oscillators: [] };
  class Ctx {
    constructor() { this.state = state; this.currentTime = 1; this.destination = {}; made.ctx = this; }
    resume() { made.resumed = true; if (made.unlock) this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { const o = { frequency: {}, connect() {}, start: vi.fn(), stop: vi.fn() }; made.oscillators.push(o); return o; }
  }
  window.AudioContext = Ctx;
  return made;
}

beforeEach(() => resetAudioForTests());
afterEach(() => { delete window.AudioContext; });

describe('alert sound', () => {
  it('plays two tones (880 Hz then 660 Hz) when audio is allowed', () => {
    const made = fakeContext('running');
    expect(playAlert()).toBe(true);
    expect(made.oscillators.map((o) => o.frequency.value)).toEqual([880, 660]);
    expect(made.oscillators[1].start).toHaveBeenCalledWith(1.3);
    expect(isAudioBlocked()).toBe(false);
  });

  it('is blocked, silent and returns false until the user has clicked', () => {
    const made = fakeContext('suspended');
    expect(isAudioBlocked()).toBe(true);
    expect(playAlert()).toBe(false);
    expect(made.oscillators).toHaveLength(0);
    expect(made.resumed).toBe(true); // it tried
  });

  it('resumeAudio unlocks a suspended context after a click', async () => {
    const made = fakeContext('suspended');
    made.unlock = true;
    expect(await resumeAudio()).toBe(true);
    expect(isAudioBlocked()).toBe(false);
    expect(playAlert()).toBe(true);
  });

  it('does nothing and does not throw when the browser has no Web Audio', () => {
    expect(playAlert()).toBe(false);
    expect(isAudioBlocked()).toBe(false);
  });

  it('survives a context that cannot be created', () => {
    window.AudioContext = class { constructor() { throw new Error('no'); } };
    expect(playAlert()).toBe(false);
  });
});
