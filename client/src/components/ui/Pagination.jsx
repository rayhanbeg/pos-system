import { Button } from './Button.jsx';

export function Pagination({ page, pages, onChange }) {
  if (pages < 2) return null;
  return <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-muted">
    <span>Page {page} of {pages}</span>
    <div className="flex gap-2"><Button variant="secondary" className="min-h-9 px-3" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button><Button variant="secondary" className="min-h-9 px-3" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button></div>
  </div>;
}
