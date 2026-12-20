import { useEffect, useId, useState } from 'react';
import axios from 'axios';
import Avatar from '../Avatar/Avatar.jsx';
import Icon from '../Icon/Icon.jsx';
import { searchPatients } from '../../services/patients/patients.service.js';
import { formatAge, formatSex } from '../../lib/patient.js';
import { formatPhone } from '../../lib/phone.js';

const DEBOUNCE_MS = 250;

// Step 1: find the patient by name, phone or patient number.
export default function PatientSearch({ onSelect, inputRef, disabled = false, stepLabel = true, emptyMessage = 'No patient found. Add a new patient below.' }) {
  const listId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [active, setActive] = useState(-1);

  // Every keystroke cancels the previous timer and request, so at most one request is sent per
  // 250 ms and a slow older answer can never replace a newer one.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults([]);
      setStatus('idle');
      setActive(-1);
      return undefined;
    }
    setStatus('loading');
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const patients = await searchPatients(text, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setResults(patients.slice(0, 20));
        setStatus('done');
        setActive(-1);
      } catch (err) {
        if (controller.signal.aborted || axios.isCancel(err)) return;
        setStatus('error');
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function choose(patient) {
    setQuery('');
    onSelect(patient);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setQuery('');
    } else if (e.key === 'ArrowDown' && results.length > 0) {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp' && results.length > 0) {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && active >= 0 && results[active]) {
      e.preventDefault();
      choose(results[active]);
    }
  }

  const showList = status === 'done' && results.length > 0;

  return (
    <div>
      {stepLabel ? (
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-xs text-white">1</span>
          Find the patient
        </p>
      ) : null}
      <div className="relative">
        <span className="absolute left-3 top-3 text-slate-400"><Icon name="search" className="h-4 w-4" /></span>
        <input
          ref={inputRef}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-autocomplete="list"
          aria-label="Search by name, phone or patient number"
          placeholder="Name, phone or patient number"
          autoComplete="off"
          autoFocus
          disabled={disabled}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50"
        />
      </div>

      {status === 'loading' ? <p className="mt-2 text-sm text-slate-500" role="status">Searching…</p> : null}
      {status === 'error' ? (
        <p className="mt-2 text-sm text-red-600" role="alert">Could not search. Check the connection and try again.</p>
      ) : null}
      {status === 'done' && results.length === 0 ? (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
          {emptyMessage}
        </p>
      ) : null}

      {showList ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Matching patients"
          className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 text-sm"
        >
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-brand-50 ${i === active ? 'bg-brand-50' : ''}`}
            >
              <Avatar name={p.full_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.full_name}</p>
                <p className="truncate text-slate-500">
                  {[p.patient_number, p.phone ? formatPhone(p.phone) : null, formatAge(p), formatSex(p.sex)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="font-semibold text-brand-700">Select</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
