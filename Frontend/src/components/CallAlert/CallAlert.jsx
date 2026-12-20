import { useEffect, useState } from 'react';
import { isAudioBlocked, playAlert, resumeAudio } from '../../lib/alert-sound.js';

const REPEAT_MS = 10_000;

// The amber banner for a patient the doctor has called and reception has not yet acknowledged.
// It also owns the beep: once when the call appears, then every 10 seconds until it is acknowledged.
export default function CallAlert({ visit, muted = false, busy = false, disabled = false, onNotified }) {
  const [blocked, setBlocked] = useState(false);
  const callKey = visit ? `${visit.id}:${visit.called_at}` : null;

  useEffect(() => {
    if (!callKey || muted) {
      setBlocked(false);
      return undefined;
    }
    const beep = () => setBlocked(!playAlert() && isAudioBlocked());
    beep();
    const timer = setInterval(beep, REPEAT_MS);
    // The first click anywhere on the page lets the browser play sound.
    const unlock = () => resumeAudio().then((ok) => ok && setBlocked(false));
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', unlock);
    };
  }, [callKey, muted]);

  if (!visit) return null;

  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 shadow-card">
      <span className="h-3.5 w-3.5 animate-pulse-ring rounded-full bg-amber-500" />
      <div>
        <p className="font-semibold text-amber-900">
          Doctor is calling #{visit.queue_number} {visit.patient.full_name}
        </p>
        <p className="text-sm text-amber-800">Please call the patient into the room, then confirm.</p>
        {blocked && !muted ? (
          <button
            type="button"
            onClick={async () => {
              await resumeAudio();
              setBlocked(!playAlert() && isAudioBlocked());
            }}
            className="mt-1 text-sm font-semibold text-amber-900 underline"
          >
            Click here to enable sound
          </button>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onNotified(visit)}
        disabled={busy || disabled}
        className="ml-auto rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? 'Saving…' : 'Patient Notified'}
      </button>
    </div>
  );
}
