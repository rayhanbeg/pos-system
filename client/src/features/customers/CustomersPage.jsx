import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useGetCustomersQuery } from '../../app/services/api.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatMoney } from '../../utils/formatters.js';

export function CustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useGetCustomersQuery({ q: search, page, limit: 20 });
  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Customers</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Customer accounts</h1><p className="mt-1 text-sm text-muted">Purchase history and outstanding due balances.</p></div>
    <Panel>
      <label className="relative mb-4 block max-w-sm"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Search customers" placeholder="Search name or phone" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="w-full rounded-lg border-slate-300 pl-9 text-sm focus:border-accent focus:ring-accent" /></label>
      {isError ? <ErrorState message={error?.data?.message || 'Could not load customers.'} onRetry={refetch} /> : isLoading ? <LoadingState label="Loading customers…" /> : data?.items.length === 0 ? <EmptyState title="No customers found" description={search ? 'Try a different search.' : 'Customers created during a due sale will appear here.'} /> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Customer</th><th className="pb-3 pr-4 font-medium">Phone</th><th className="pb-3 pr-4 text-right font-medium">Outstanding due</th><th className="pb-3 font-medium">Account</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((customer) => <tr key={customer.id}><td className="py-3 pr-4 font-medium text-ink">{customer.name}</td><td className="py-3 pr-4 text-slate-600">{customer.phone || '—'}</td><td className={`py-3 pr-4 text-right ${customer.duePaisa ? 'font-semibold text-amber-700' : 'text-slate-600'}`}>{formatMoney(customer.duePaisa)}</td><td className="py-3"><Link to={`/customers/${customer.id}`} className="font-semibold text-accent hover:underline">View history</Link></td></tr>)}</tbody></table></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted"><span>{data.total} customer{data.total === 1 ? '' : 's'}</span><Pagination page={data.page} pages={data.pages} onChange={setPage} /></div>
      </>}
    </Panel>
  </div>;
}
