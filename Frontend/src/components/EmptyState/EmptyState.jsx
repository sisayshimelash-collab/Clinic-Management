import Icon from '../Icon/Icon.jsx';

export default function EmptyState({ icon = 'inbox', title, description, actionLabel, onAction }) {
  return (
    <div className="py-6 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
        <Icon name={icon} />
      </span>
      <p className="mt-3 font-semibold">{title}</p>
      {description ? <p className="text-sm text-slate-500">{description}</p> : null}
      {actionLabel ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
