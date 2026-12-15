export function Panel({ title, description, children, className = '' }) {
  return <section className={`rounded-xl border border-slate-200 bg-white p-6 ${className}`}>
    {(title || description) && <div className="mb-5"><h2 className="text-base font-semibold text-ink">{title}</h2>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>}
    {children}
  </section>;
}
