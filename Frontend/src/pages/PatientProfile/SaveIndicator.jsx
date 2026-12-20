import Icon from '../../components/Icon/Icon.jsx';
import { formatClockTime } from '../../lib/queue-stats.js';

// Always says whether the notes are safe. The region is announced politely to screen readers.
export default function SaveIndicator({ status, savedAt, error, onRetry }) {
  let content;
  if (status === 'saved') {
    content = (
      <span className="inline-flex items-center gap-1.5 text-emerald-700">
        <Icon name="check" className="h-4 w-4" />
        {savedAt ? `Saved ${formatClockTime(savedAt)}` : 'Saved'}
      </span>
    );
  } else if (status === 'saving') {
    content = <span className="text-slate-600">Saving…</span>;
  } else if (status === 'dirty') {
    content = <span className="text-amber-700">Unsaved changes</span>;
  } else if (status === 'offline') {
    content = <span className="font-semibold text-red-700">Not saved: offline</span>;
  } else if (status === 'failed') {
    content = (
      <span className="inline-flex flex-wrap items-center gap-2 text-red-700">
        <span className="font-semibold">Not saved</span>
        {error?.message ? <span className="font-normal">{error.message}</span> : null}
        <button type="button" onClick={onRetry} className="min-h-[36px] rounded-lg border border-red-300 px-3 py-1 font-semibold hover:bg-red-50">
          Retry
        </button>
      </span>
    );
  } else {
    content = <span className="text-slate-500">Notes save automatically</span>;
  }
  return (
    <div aria-live="polite" className="text-sm">
      {content}
    </div>
  );
}
