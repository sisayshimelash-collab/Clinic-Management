// Age is shown exactly as recorded when there is no birth date. It is never recalculated.
export function formatAge(patient) {
  if (patient?.birth_date) {
    const [y, m, d] = String(patient.birth_date).slice(0, 10).split('-').map(Number);
    const now = new Date();
    let years = now.getFullYear() - y;
    const beforeBirthday =
      now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d);
    if (beforeBirthday) years -= 1;
    return `${Math.max(years, 0)} y`;
  }
  if (patient?.age !== null && patient?.age !== undefined) return `${patient.age} y`;
  return '—';
}

export function initials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function formatSex(sex) {
  if (sex === 'female') return 'F';
  if (sex === 'male') return 'M';
  return '—';
}
