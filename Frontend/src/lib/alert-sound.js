// A two-tone beep made with the Web Audio API, so no audio file is needed.
let context = null;

function getContext() {
  if (context) return context;
  const Ctx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  if (!Ctx) return null;
  try {
    context = new Ctx();
  } catch {
    context = null;
  }
  return context;
}

// True when the browser is holding the sound back until the user clicks something.
export function isAudioBlocked() {
  const ctx = getContext();
  return Boolean(ctx) && ctx.state === 'suspended';
}

export async function resumeAudio() {
  const ctx = getContext();
  if (ctx && ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      /* still blocked */
    }
  }
  return !isAudioBlocked();
}

function tone(ctx, frequency, start, length) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.35, start + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

// Plays the beep. Returns false when the browser blocked it (no click on the page yet).
export function playAlert() {
  const ctx = getContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (ctx.state !== 'running') return false;
  const now = ctx.currentTime;
  tone(ctx, 880, now, 0.28);
  tone(ctx, 660, now + 0.3, 0.38);
  return true;
}

// For tests.
export function resetAudioForTests() {
  context = null;
}
