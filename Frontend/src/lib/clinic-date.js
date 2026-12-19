// Today's date as YYYY-MM-DD in the clinic's time zone (VITE_APP_TIMEZONE).
export function clinicToday() {
  const timeZone = import.meta.env.VITE_APP_TIMEZONE || 'Africa/Addis_Ababa';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
