export function Button({ children, className = '', variant = 'primary', ...props }) {
  const styles = variant === 'secondary'
    ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
    : 'bg-accent text-white hover:bg-teal-800';
  return <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`} {...props}>{children}</button>;
}
