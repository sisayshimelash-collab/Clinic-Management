import Icon from '../Icon/Icon.jsx';

export default function ErrorState({ title = 'Something went wrong', description, onRetry }) {
  return (
    <div className="py-6 text-center" role="alert">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-red-50 text-red-600">
        <Icon name="alert" />
      </span>
      <p className="mt-3 font-semibold">{title}</p>
      {description ? <p className="text-sm text-slate-500">{description}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
