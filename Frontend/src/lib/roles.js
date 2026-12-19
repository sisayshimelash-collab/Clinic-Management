export function homePathFor(role) {
  return role === 'doctor' ? '/doctor' : '/reception';
}
