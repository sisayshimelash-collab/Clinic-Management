export default function SectionHeading({ title, description }) {
  return (
    <div className="mb-4">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <span className="h-5 w-1 rounded bg-title" />
        {title}
      </h2>
      {description ? <p className="ml-3 mt-0.5 text-sm text-slate-500">{description}</p> : null}
    </div>
  );
}
