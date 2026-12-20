export default function CardHeader({ title, meta }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <h3 className="whitespace-nowrap font-bold">{title}</h3>
      {meta ? <span className="text-sm text-slate-500">{meta}</span> : null}
    </div>
  );
}
