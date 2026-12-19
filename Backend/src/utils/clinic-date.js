import { env } from './env.js';

// 'YYYY-MM-DD' for `now` in the clinic's time zone (APP_TIMEZONE), so the queue restarts at local midnight.
export function todayInClinicTz(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
