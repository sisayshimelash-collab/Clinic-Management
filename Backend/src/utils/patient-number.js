// The patient number is derived from patients.id and is never stored.
export function formatPatientNumber(id) {
  return `P-${String(id).padStart(6, '0')}`;
}

// 'P-000231', 'p-231' and '231' give 231. Anything else gives null.
export function parsePatientNumber(text) {
  const value = String(text ?? '').trim();
  const withPrefix = /^p-(\d{1,9})$/i.exec(value);
  if (withPrefix) {
    const id = Number(withPrefix[1]);
    return id > 0 ? id : null;
  }
  if (/^[1-9]\d{0,8}$/.test(value)) return Number(value);
  return null;
}
