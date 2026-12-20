export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const MAX_ITEMS = 20;
export const MAX_ITEM_LENGTH = 60;

// A list is stored in a TEXT column, one item per line. Items cannot contain a line break, so
// splitting on "\n" always gives back exactly what was saved.
export function serializeList(items) {
  return items.length === 0 ? null : items.join('\n');
}

export function parseList(text) {
  if (text === null || text === undefined || text === '') return [];
  return String(text).split('\n').filter((item) => item !== '');
}

// Trims, drops blank items and drops repeats (ignoring case, keeping the first spelling).
// Returns null when the value is not a list of acceptable items.
export function cleanList(value) {
  if (!Array.isArray(value)) return { error: 'Send a list of items.' };
  const seen = new Set();
  const items = [];
  for (const raw of value) {
    if (typeof raw !== 'string') return { error: 'Each item must be text.' };
    if (/[\r\n]/.test(raw)) return { error: 'An item cannot contain a line break.' };
    const item = raw.trim();
    if (item === '') continue;
    if (item.length > MAX_ITEM_LENGTH) return { error: `Each item can have up to ${MAX_ITEM_LENGTH} characters.` };
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  if (items.length > MAX_ITEMS) return { error: `Enter up to ${MAX_ITEMS} items.` };
  return { items };
}
