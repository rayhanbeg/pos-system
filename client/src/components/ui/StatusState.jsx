import { AlertCircle, LoaderCircle } from 'lucide-react';
import { Button } from './Button.jsx';

export function LoadingState({ label = 'Loading…' }) {
  return <div className="flex min-h-40 items-center justify-center gap-3 text-sm text-muted" role="status"><LoaderCircle className="h-5 w-5 animate-spin text-accent" />{label}</div>;
}

export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  return <div className="flex flex-col items-center gap-3 py-10 text-center" role="alert"><AlertCircle className="h-6 w-6 text-rose-600" /><p className="text-sm text-slate-700">{message}</p>{onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}</div>;
}

export function EmptyState({ title, description }) {
  return <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center"><p className="font-medium text-slate-700">{title}</p><p className="mt-1 text-sm text-muted">{description}</p></div>;
}
