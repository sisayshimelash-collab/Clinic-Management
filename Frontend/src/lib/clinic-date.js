// Today's date as YYYY-MM-DD in the clinic's time zone (VITE_APP_TIMEZONE).
export function clinicToday() {
  const timeZone = import.meta.env.VITE_APP_TIMEZONE || 'Africa/Addis_Ababa';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-12-18" -> "18 Dec 2026". Plain text work, so no time zone can shift the day.
export function formatVisitDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  if (!match) return '—';
  return `${match[3]} ${MONTHS[Number(match[2]) - 1]} ${match[1]}`;
}
