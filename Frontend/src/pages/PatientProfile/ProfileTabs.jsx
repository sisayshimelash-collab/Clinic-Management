import { formatVisitDate } from '../../lib/clinic-date.js';

// Only the Notes tab exists so far. Its content is built in T-29; the other tabs arrive with
// Milestones 4 and 5, and tabs without content are not shown.
export default function ProfileTabs({ visit }) {
  return (
    <div className="min-w-0 self-start rounded-2xl border border-slate-200/80 bg-white shadow-card xl:col-span-2">
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-3 text-sm">
        <button
          type="button"
          role="tab"
          id="tab-notes"
          aria-selected="true"
          aria-controls="panel-notes"
          className="min-h-[44px] border-b-2 border-brand-600 px-4 py-2.5 font-semibold text-brand-700"
        >
          Notes
        </button>
      </div>
      <div role="tabpanel" id="panel-notes" aria-labelledby="tab-notes" className="space-y-3 p-6">
        {visit ? (
          <p className="font-semibold">Visit notes · {formatVisitDate(visit.visit_date)}</p>
        ) : (
          <p className="text-sm text-slate-500">Select a visit from the history to see its notes.</p>
        )}
      </div>
    </div>
  );
}
