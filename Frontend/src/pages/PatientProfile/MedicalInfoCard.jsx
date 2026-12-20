import { useState } from 'react';
import CardHeader from '../../components/CardHeader/CardHeader.jsx';
import ErrorState from '../../components/ErrorState/ErrorState.jsx';
import Skeleton from '../../components/Skeleton/Skeleton.jsx';
import { useToast } from '../../components/Toast/ToastProvider.jsx';
import MedicalInfoForm from './MedicalInfoForm.jsx';

function Chips({ items, tone, empty }) {
  if (items.length === 0) return <dd className="mt-1.5 text-slate-500">{empty}</dd>;
  return (
    <dd className="mt-1.5 flex flex-wrap gap-2">
      {items.map((item) => <span key={item} className={`rounded-full px-3 py-1 font-semibold ${tone}`}>{item}</span>)}
    </dd>
  );
}

export default function MedicalInfoCard({ patientId, section, connected, onSaved, onRetry }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const { data, loading, error } = section;

  let body;
  if (loading) {
    body = <div className="p-5"><Skeleton rows={2} /></div>;
  } else if (error) {
    body = <ErrorState title="Could not load medical info" description={error.message} onRetry={onRetry} />;
  } else if (editing) {
    body = (
      <MedicalInfoForm
        patientId={patientId}
        initial={data}
        canSave={connected}
        onCancel={() => setEditing(false)}
        onSaved={(saved) => {
          onSaved(saved);
          setEditing(false);
          toast.show('Medical info saved');
        }}
      />
    );
  } else {
    body = (
      <>
        <dl className="space-y-4 p-5 text-sm">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Blood type</dt>
            <dd className="mt-1.5 font-semibold">{data.blood_type ?? <span className="font-normal text-slate-500">Not recorded</span>}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Allergies</dt>
            <Chips items={data.allergies} tone="bg-red-100 text-red-700" empty="No allergies recorded" />
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Chronic conditions</dt>
            <Chips items={data.chronic_conditions} tone="bg-amber-100 text-amber-800" empty="None recorded" />
          </div>
        </dl>
        <div className="px-5 pb-5">
          <button type="button" onClick={() => setEditing(true)} className="min-h-[44px] text-sm font-semibold text-brand-700 hover:underline">
            Edit medical info
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <CardHeader title="Medical info" meta="Edited by the doctor only" />
      {body}
    </div>
  );
}
