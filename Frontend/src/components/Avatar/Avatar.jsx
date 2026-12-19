import { initials } from '../../lib/patient.js';
import { toneFor, TONE_CLASSES } from '../../lib/tone.js';

const SIZES = { sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-xs', lg: 'h-12 w-12 text-sm' };

export default function Avatar({ name, size = 'md' }) {
  return (
    <span
      className={`grid place-items-center rounded-full font-bold ${SIZES[size] || SIZES.md} ${TONE_CLASSES[toneFor(name)]}`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
