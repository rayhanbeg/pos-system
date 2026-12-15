import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGetCustomerDetailQuery } from '../../app/services/api.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';
import { DueCollectionDialog } from '../sales/SaleActionDialogs.jsx';

export function CustomerDetailPage() {
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const [collectingSale, setCollectingSale] = useState(null);
  const { currentData, isLoading, isFetching, isError, error, refetch } = useGetCustomerDetailQuery({ id, page, limit: 20 });
  if (isLoading || isFetching) return <LoadingState label="Loading customer account…" />;
  if (isError) return <ErrorState message={error?.data?.message || 'Could not load this customer.'} onRetry={refetch} />;
  const customer = currentData?.customer;
  if (!customer) return <ErrorState message="Customer not found." />;
  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Customer accounts</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{customer.name}</h1><p className="mt-1 text-sm text-muted">{customer.phone || 'No phone number'}</p></div>
    <div className="mb-4 grid gap-4 sm:grid-cols-2"><Panel title="Outstanding due"><p className={`text-2xl font-semibold ${currentData.duePaisa ? 'text-amber-700' : 'text-ink'}`}>{formatMoney(currentData.duePaisa)}</p><p className="mt-1 text-xs text-muted">Cashiers see this customer’s balance for their own sales only.</p></Panel><Panel title="Purchase history"><p className="text-2xl font-semibold text-ink">{currentData.total}</p><p className="mt-1 text-xs text-muted">Sales on this account</p></Panel></div>
    <Panel title="Purchases and balances">
      {currentData.sales.length === 0 ? <p className="text-sm text-slate-600">This customer has no sales in your accessible history.</p> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Date</th><th className="pb-3 pr-4 font-medium">Invoice</th><th className="pb-3 pr-4 text-right font-medium">Total</th><th className="pb-3 pr-4 text-right font-medium">Due</th><th className="pb-3 pr-4 font-medium">Status</th><th className="pb-3 font-medium">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{currentData.sales.map((sale) => <tr key={sale.id}><td className="whitespace-nowrap py-3 pr-4 text-slate-600">{formatDhakaDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</td><td className="py-3 pr-4"><Link to={`/sales/${sale.id}`} className="font-semibold text-accent hover:underline">{sale.invoiceNumber}</Link></td><td className="py-3 pr-4 text-right text-slate-700">{formatMoney(sale.totalPaisa)}</td><td className="py-3 pr-4 text-right text-slate-700">{formatMoney(sale.duePaisa)}</td><td className="py-3 pr-4 capitalize text-slate-600">{sale.status.replaceAll('_', ' ')}</td><td className="py-3">{sale.duePaisa > 0 && sale.status !== 'voided' ? <Button variant="secondary" className="min-h-8 px-2 py-1 text-xs" onClick={() => setCollectingSale(sale)}>Collect due</Button> : <span className="text-xs text-muted">-</span>}</td></tr>)}</tbody></table></div>
        <div className="mt-4 flex justify-end"><Pagination page={currentData.page} pages={currentData.pages} onChange={setPage} /></div>
      </>}
    </Panel>
    {collectingSale && <DueCollectionDialog sale={collectingSale} onClose={() => setCollectingSale(null)} />}
  </div>;
}
