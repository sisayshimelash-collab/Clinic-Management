export const TONES = ['violet', 'sky', 'amber', 'emerald', 'rose', 'slate'];

// Full class strings so Tailwind can see them.
export const TONE_CLASSES = {
  violet: 'bg-violet-100 text-violet-600',
  sky: 'bg-sky-100 text-sky-600',
  amber: 'bg-amber-100 text-amber-600',
  emerald: 'bg-emerald-100 text-emerald-600',
  rose: 'bg-rose-100 text-rose-600',
  slate: 'bg-slate-100 text-slate-500',
};

// A stable tone for any string, so the same person always gets the same colour.
export function toneFor(name) {
  const text = String(name || '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return TONES[hash % TONES.length];
}
