import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useGetCashiersQuery, useGetSalesQuery, useGetSessionQuery } from '../../app/services/api.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';

function statusLabel(status) {
  return ({ completed: 'Completed', partially_returned: 'Partially returned', returned: 'Returned', voided: 'Voided' })[status] || status;
}

export function SalesPage() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ from: '', to: '', cashierId: '', payment: '', status: '', q: '' });
  const { data: session } = useGetSessionQuery();
  const isAdmin = session?.user?.role === 'admin';
  const cashierQuery = useGetCashiersQuery(undefined, { skip: !isAdmin });
  const params = { page, limit: 20, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) };
  const { data, isLoading, isError, error, refetch } = useGetSalesQuery(params);
  function updateFilter(name, value) { setFilters((current) => ({ ...current, [name]: value })); setPage(1); }

  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Sales</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Sales history</h1><p className="mt-1 text-sm text-muted">Review completed sales, returns, voids and invoice reprints.</p></div>
    <Panel>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <label className="relative xl:col-span-2"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Search invoices or customers" placeholder="Invoice or customer" value={filters.q} onChange={(event) => updateFilter('q', event.target.value)} className="w-full rounded-lg border-slate-300 pl-9 text-sm focus:border-accent focus:ring-accent" /></label>
        <label className="text-xs font-medium text-slate-600">From<input type="date" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" /></label>
        <label className="text-xs font-medium text-slate-600">To<input type="date" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" /></label>
        <select aria-label="Filter sales by payment" value={filters.payment} onChange={(event) => updateFilter('payment', event.target.value)} className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="">All payments</option><option value="cash">Cash</option><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="card">Card</option></select>
        <select aria-label="Filter sales by status" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)} className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="">All statuses</option><option value="completed">Completed</option><option value="partially_returned">Partially returned</option><option value="returned">Returned</option><option value="voided">Voided</option></select>
      </div>
      {isAdmin && <label className="mb-4 block max-w-sm text-xs font-medium text-slate-600">Cashier<select aria-label="Filter sales by cashier" value={filters.cashierId} onChange={(event) => updateFilter('cashierId', event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="">All staff</option>{(cashierQuery.data?.items || []).map((person) => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}</select></label>}
      {cashierQuery.isError && isAdmin && <p role="alert" className="mb-3 text-sm text-rose-700">Could not load staff filter.</p>}
      {isError ? <ErrorState message={error?.data?.message || 'Could not load sales.'} onRetry={refetch} /> : isLoading ? <LoadingState label="Loading sales…" /> : data?.items.length === 0 ? <EmptyState title="No sales found" description={Object.values(filters).some(Boolean) ? 'Try changing the date or filters.' : 'Completed sales will appear here.'} /> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Invoice</th><th className="pb-3 pr-4 font-medium">Date</th><th className="pb-3 pr-4 font-medium">Cashier</th><th className="pb-3 pr-4 font-medium">Customer</th><th className="pb-3 pr-4 font-medium">Payment</th><th className="pb-3 pr-4 text-right font-medium">Total</th><th className="pb-3 pr-4 text-right font-medium">Due</th><th className="pb-3 font-medium">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((sale) => <tr key={sale.id}><td className="py-3 pr-4"><Link to={`/sales/${sale.id}`} className="font-semibold text-accent hover:underline">{sale.invoiceNumber}</Link></td><td className="whitespace-nowrap py-3 pr-4 text-slate-600">{formatDhakaDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</td><td className="py-3 pr-4 text-slate-600">{sale.cashierName || '—'}</td><td className="py-3 pr-4 text-slate-600">{sale.customer ? <Link to={`/customers/${sale.customer}`} className="hover:text-accent hover:underline">{sale.customerName}</Link> : sale.customerName || 'Walk-in'}</td><td className="py-3 pr-4 capitalize text-slate-600">{[...new Set([...(sale.payments || []).map(({ method }) => method), ...(sale.dueCollections || []).map(({ method }) => method)])].map((method) => method === 'bkash' ? 'bKash' : method).join(', ') || 'Due'}</td><td className="py-3 pr-4 text-right font-medium text-ink">{formatMoney(sale.totalPaisa)}</td><td className="py-3 pr-4 text-right text-slate-700">{formatMoney(sale.duePaisa)}</td><td className="py-3"><span className={`rounded-full px-2 py-1 text-xs ${sale.status === 'voided' ? 'bg-rose-50 text-rose-700' : sale.status === 'completed' ? 'bg-teal-50 text-accent' : 'bg-amber-50 text-amber-800'}`}>{statusLabel(sale.status)}</span></td></tr>)}</tbody></table></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted"><span>{data.total} sale{data.total === 1 ? '' : 's'}</span><Pagination page={data.page} pages={data.pages} onChange={setPage} /></div>
      </>}
    </Panel>
  </div>;
}
