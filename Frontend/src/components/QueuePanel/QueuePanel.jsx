import { useState } from 'react';
import Avatar from '../Avatar/Avatar.jsx';
import CardHeader from '../CardHeader/CardHeader.jsx';
import EmptyState from '../EmptyState/EmptyState.jsx';
import ErrorState from '../ErrorState/ErrorState.jsx';
import Modal from '../Modal/Modal.jsx';
import Skeleton from '../Skeleton/Skeleton.jsx';
import StatusPill from '../StatusPill/StatusPill.jsx';

export const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'waiting', label: 'Waiting', match: (v) => v.status === 'waiting' },
  { key: 'active', label: 'Active', match: (v) => v.status === 'called' || v.status === 'in_consultation' },
  { key: 'done', label: 'Done', match: (v) => ['completed', 'skipped', 'cancelled'].includes(v.status) },
];

const LINK = 'font-medium hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline';

// Today's queue for reception: filter, reprint the card, cancel a waiting visit, confirm a call.
export default function QueuePanel({
  id = 'queue',
  visits,
  loading,
  error,
  offline = false,
  notifyingId = null,
  onRetry,
  onRegister,
  onCard,
  onCancel, // async (visit) => void; throws on failure
  onNotified,
}) {
  const [filter, setFilter] = useState('all');
  const [confirming, setConfirming] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');

  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, visits.filter(f.match).length]));
  const shown = visits.filter(FILTERS.find((f) => f.key === filter).match);
  const waiting = counts.waiting;

  async function confirmCancel() {
    setCancelling(true);
    setCancelError('');
    try {
      await onCancel(confirming);
      setConfirming(null);
    } catch (err) {
      setCancelError(err?.message || 'Could not cancel the visit.');
    } finally {
      setCancelling(false);
    }
  }
  function closeConfirm() {
    if (cancelling) return;
    setConfirming(null);
    setCancelError('');
  }

  let body;
  if (loading) {
    body = (
      <div className="p-5">
        <Skeleton rows={4} />
      </div>
    );
  } else if (error) {
    body = <ErrorState title="Could not load the queue" description={error} onRetry={onRetry} />;
  } else if (visits.length === 0) {
    body = (
      <EmptyState
        icon="inbox"
        title="No visits yet today"
        description="Registered patients will appear here."
        actionLabel="Register a visit"
        onAction={onRegister}
      />
    );
  } else if (shown.length === 0) {
    body = <p className="px-5 py-8 text-center text-sm text-slate-500">No visits in this filter.</p>;
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-16 py-2.5 pl-5">No.</th>
              <th>Patient</th>
              <th>Status</th>
              <th className="pr-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((v) => {
              const pending = v.status === 'called' && !v.notified_at;
              return (
                <tr key={v.id} className={pending ? 'bg-amber-50/70' : 'hover:bg-slate-50'}>
                  <td className="py-3 pl-5 text-lg font-extrabold">{v.queue_number}</td>
                  <td className="pr-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={v.patient.full_name} />
                      <div className="min-w-0">
                        <p className="font-medium">{v.patient.full_name}</p>
                        <p className="text-xs text-slate-500">{v.reason}</p>
                      </div>
                    </div>
                  </td>
                  <td className="pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill status={v.status} />
                      {v.status === 'called' && v.notified_at ? <span className="text-xs text-slate-500">notified</span> : null}
                    </div>
                  </td>
                  <td className="space-x-3 whitespace-nowrap pr-5 text-right">
                    <button type="button" onClick={() => onCard(v)} className={`${LINK} text-slate-500 hover:text-brand-700`}>
                      Card
                    </button>
                    {pending ? (
                      <button type="button" onClick={() => onNotified(v)} disabled={offline || notifyingId === v.id} className={`${LINK} text-brand-700`}>
                        Notified
                      </button>
                    ) : null}
                    {v.status === 'waiting' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelError('');
                          setConfirming(v);
                        }}
                        disabled={offline}
                        className={`${LINK} text-red-600`}
                      >
                        Cancel
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div id={id} className="self-start rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Today's queue" meta={loading || error ? '' : `${visits.length} ${visits.length === 1 ? 'visit' : 'visits'} · ${waiting} waiting`} />
      <div className="flex flex-wrap gap-2 px-5 pt-4 text-sm" role="group" aria-label="Filter queue">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-full px-3.5 py-1.5 font-medium ${filter === f.key ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
          >
            {f.label} <span className="opacity-70">{loading || error ? '' : counts[f.key]}</span>
          </button>
        ))}
      </div>
      <div className="mt-3">{body}</div>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Cancel is available only while a visit is waiting.</p>

      <Modal open={Boolean(confirming)} onClose={closeConfirm} title="Cancel this visit?" size="sm">
        {confirming ? (
          <div>
            <p className="text-slate-700">
              Cancel visit #{confirming.queue_number} {confirming.patient.full_name}? The patient leaves the queue.
            </p>
            {cancelError ? (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {cancelError}
              </p>
            ) : null}
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={closeConfirm} disabled={cancelling} className="flex-1 rounded-xl border border-slate-300 py-2.5 font-semibold hover:bg-slate-50 disabled:opacity-60">
                Keep
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                disabled={cancelling || offline}
                className="flex-1 rounded-xl bg-red-600 py-2.5 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {cancelling ? 'Cancelling…' : 'Cancel visit'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
