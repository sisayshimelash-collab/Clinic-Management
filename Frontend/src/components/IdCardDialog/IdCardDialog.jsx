import Icon from '../Icon/Icon.jsx';
import IdCard from '../IdCard/IdCard.jsx';
import Modal from '../Modal/Modal.jsx';
import { useClinic } from '../../hooks/useClinic.js';

// Prints only the card: adds a body class that index.css uses to hide everything else, sets the page
// to card size, prints, and always puts the page back afterwards.
export function printCard() {
  const style = document.createElement('style');
  style.textContent = '@page { size: 85.6mm 54mm; margin: 0 }';
  document.head.appendChild(style);
  document.body.classList.add('print-card');
  try {
    window.print();
  } finally {
    document.body.classList.remove('print-card');
    style.remove();
  }
}

export default function IdCardDialog({ open, onClose, patient, queueNumber, title = 'Patient ID card' }) {
  const { clinic, loading, error, retry } = useClinic();
  const canPrint = Boolean(clinic) && !loading && !error;

  return (
    <Modal open={open} onClose={onClose} title={title} bare>
      {patient ? (
        <>
          {queueNumber ? (
            <div className="no-print mb-4 flex items-center justify-between rounded-xl bg-white px-4 py-3 shadow-card">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Queue number today</p>
                <p className="text-sm text-slate-600">{patient.full_name} · call by name or number</p>
              </div>
              <span className="text-5xl font-extrabold leading-none text-brand-700">{queueNumber}</span>
            </div>
          ) : null}

          {error ? (
            <div role="alert" className="no-print mb-4 rounded-xl bg-white px-4 py-3 text-center shadow-card">
              <p className="font-semibold text-red-700">Could not load clinic details.</p>
              <button
                type="button"
                onClick={retry}
                className="mt-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
              >
                Try again
              </button>
            </div>
          ) : (
            <IdCard clinic={clinic} patient={patient} loading={loading} />
          )}

          <div className="no-print mt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl bg-white/15 py-3 font-semibold text-white hover:bg-white/25"
            >
              Done
            </button>
            <button
              type="button"
              onClick={printCard}
              disabled={!canPrint}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-3 font-semibold text-brand-700 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon name="printer" />
              <span>Print ID card</span>
            </button>
          </div>
          <p className="no-print mt-3 text-center text-xs text-white/70">
            Print on card stock (85.6 × 54 mm). Returning patients only need a reprint if they lost the card.
          </p>
        </>
      ) : null}
    </Modal>
  );
}
