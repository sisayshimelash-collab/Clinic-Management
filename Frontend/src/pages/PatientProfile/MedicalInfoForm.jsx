import { useId, useState } from 'react';
import { saveMedicalInfo } from '../../services/medical/medical.service.js';

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const MAX_ITEMS = 20;
const MAX_LENGTH = 60;

const sameText = (a, b) => a.toLowerCase() === b.toLowerCase();

// A text box that turns what you type into removable chips. Enter or a comma adds one, Backspace on
// an empty box removes the last one.
function TagInput({ label, items, onChange, tone, disabled, error }) {
  const id = useId();
  const [text, setText] = useState('');
  const full = items.length >= MAX_ITEMS;

  function add(values) {
    let next = items;
    for (const raw of values) {
      const value = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_LENGTH);
      if (!value || next.length >= MAX_ITEMS || next.some((x) => sameText(x, value))) continue;
      next = [...next, value];
    }
    if (next !== items) onChange(next);
  }

  function onType(e) {
    const value = e.target.value;
    if (value.includes(',')) {
      const parts = value.split(',');
      add(parts.slice(0, -1));
      setText(parts[parts.length - 1]);
    } else {
      setText(value);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault(); // Enter adds a chip; it must not save the form
      add([text]);
      setText('');
    } else if (e.key === 'Backspace' && text === '' && items.length > 0) {
      onChange(items.slice(0, -1));
    }
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className={`flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2 focus-within:ring-2 focus-within:ring-brand-500 ${error ? 'border-red-400' : 'border-slate-300'}`}>
        {items.map((item) => (
          <span key={item} className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-sm font-semibold ${tone}`}>
            {item}
            <button
              type="button"
              onClick={() => onChange(items.filter((x) => x !== item))}
              disabled={disabled}
              aria-label={`Remove ${item}`}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-black/10"
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          onChange={onType}
          onKeyDown={onKeyDown}
          onBlur={() => {
            add([text]);
            setText('');
          }}
          maxLength={MAX_LENGTH}
          disabled={disabled || full}
          placeholder={full ? `Up to ${MAX_ITEMS} items` : 'Type and press Enter'}
          aria-describedby={error ? `${id}-error` : undefined}
          className="min-h-[32px] min-w-[8rem] flex-1 bg-transparent px-1 text-sm focus:outline-none"
        />
      </div>
      {error ? <p id={`${id}-error`} className="mt-1 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

// Blood type and two chip lists. Save shows what the server stored, never the typed values.
export default function MedicalInfoForm({ patientId, initial, canSave, onSaved, onCancel }) {
  const [bloodType, setBloodType] = useState(initial.blood_type ?? '');
  const [allergies, setAllergies] = useState(initial.allergies);
  const [conditions, setConditions] = useState(initial.chronic_conditions);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [general, setGeneral] = useState('');
  const typeId = useId();

  async function submit(e) {
    e.preventDefault();
    if (saving || !canSave) return;
    setSaving(true);
    setErrors({});
    setGeneral('');
    try {
      const saved = await saveMedicalInfo(patientId, {
        blood_type: bloodType || null,
        allergies,
        chronic_conditions: conditions,
      });
      onSaved(saved);
    } catch (err) {
      const byField = {};
      for (const item of err.errors ?? []) byField[item.field] = item.message;
      setErrors(byField);
      setGeneral(Object.keys(byField).length > 0 ? '' : err.message || 'Could not save.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-5" noValidate>
      <div>
        <label htmlFor={typeId} className="mb-1.5 block text-sm font-medium">Blood type</label>
        <select
          id={typeId}
          value={bloodType}
          onChange={(e) => setBloodType(e.target.value)}
          disabled={saving}
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <option value="">Not recorded</option>
          {BLOOD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        {errors.blood_type ? <p className="mt-1 text-sm text-red-600">{errors.blood_type}</p> : null}
      </div>
      <TagInput label="Allergies" items={allergies} onChange={setAllergies} tone="bg-red-100 text-red-700" disabled={saving} error={errors.allergies} />
      <TagInput label="Chronic conditions" items={conditions} onChange={setConditions} tone="bg-amber-100 text-amber-800" disabled={saving} error={errors.chronic_conditions} />
      {general ? <p role="alert" className="text-sm text-red-600">{general}</p> : null}
      {!canSave ? <p className="text-sm text-amber-700">You are offline. Saving is paused until the connection returns.</p> : null}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving || !canSave}
          className="min-h-[44px] rounded-xl bg-brand-600 px-5 py-2.5 font-semibold text-white shadow-lift hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-[44px] rounded-xl border border-slate-300 px-5 py-2.5 font-semibold hover:bg-slate-50 disabled:opacity-60">
          Cancel
        </button>
      </div>
    </form>
  );
}
