// '0911 22 33 44' and '0911-22-33-44' are both stored as '0911223344'.
export function normalizePhone(text) {
  return String(text ?? '').replace(/[\s-]/g, '');
}
