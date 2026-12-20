const timeZone = () => import.meta.env.VITE_APP_TIMEZONE || 'Africa/Addis_Ababa';

// Everything on the reception dashboard tiles comes from the visits list, no extra request.
export function queueStats(visits) {
  const by = (status) => visits.filter((v) => v.status === status);
  const waiting = by('waiting');
  const called = visits.filter((v) => v.status === 'called' || v.status === 'in_consultation');
  const skipped = by('skipped');
  const cancelled = by('cancelled');
  const highest = visits.reduce((max, v) => Math.max(max, v.queue_number), 0);
  return {
    total: visits.length - cancelled.length,
    waiting: waiting.length,
    nextWaiting: waiting[0] ?? null, // the list is sorted by queue number
    inRoom: called.length,
    firstInRoom: called[0] ?? null,
    completed: by('completed').length,
    skipped: skipped.length,
    cancelled: cancelled.length,
    nextNumber: highest + 1,
    firstRegisteredAt: visits.reduce((min, v) => (!min || v.registered_at < min ? v.registered_at : min), null),
  };
}

// The first call alert still waiting for reception (called, not yet notified). Survives a refresh.
export function pendingCall(visits) {
  return visits.find((v) => v.status === 'called' && !v.notified_at) ?? null;
}

export function formatClockTime(iso) {
  if (!iso || Number.isNaN(new Date(iso).getTime())) return ''; // a bad value must never crash a page
  return new Intl.DateTimeFormat('en-GB', { timeZone: timeZone(), hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}

export function formatLongDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: timeZone(), weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now);
}

export function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timeZone(), hour: '2-digit', hour12: false }).format(now)) % 24;
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
