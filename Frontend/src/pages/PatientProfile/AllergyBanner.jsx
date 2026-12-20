import Icon from '../../components/Icon/Icon.jsx';

// FR-18: the red bar is part of the page, above everything else, and shown only when allergies exist.
export default function AllergyBanner({ allergies }) {
  if (!allergies || allergies.length === 0) return null;
  return (
    <div role="alert" className="flex items-center gap-3 rounded-2xl bg-red-600 px-5 py-3 text-white shadow-card">
      <Icon name="alert" />
      <p>
        <span className="font-bold uppercase tracking-wide">Allergies:</span> {allergies.join(', ')}
      </p>
    </div>
  );
}
