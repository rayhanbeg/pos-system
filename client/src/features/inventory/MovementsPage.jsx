import { useState } from 'react';
import { useGetMovementsQuery, useGetProductsQuery } from '../../app/services/api.js';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate } from '../../utils/formatters.js';

export function MovementsPage() {
  const [productId, setProductId] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useGetMovementsQuery({ page, limit: 20, ...(productId && { productId }) });
  const productsQuery = useGetProductsQuery({ page: 1, limit: 100 });
  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Stock movements</h1><p className="mt-1 text-sm text-muted">Opening stock, stock-in and manual adjustment history.</p></div>
    <Panel>
      <label className="mb-4 block max-w-sm text-sm font-medium text-slate-700">Filter by product<select className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" value={productId} onChange={(event) => { setProductId(event.target.value); setPage(1); }}><option value="">All products</option>{(productsQuery.data?.items || []).map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}</select></label>
      {productsQuery.isError && <p role="alert" className="mb-3 text-sm text-rose-700">Product filters could not be loaded.</p>}
      {isError ? <ErrorState message={error?.data?.message || 'Could not load stock movements.'} onRetry={refetch} /> : isLoading ? <LoadingState label="Loading stock movements..." /> : data?.items.length === 0 ? <EmptyState title="No stock movements yet" description="Stock-in, sales, returns and voids will be recorded here." /> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Date and time</th><th className="pb-3 pr-4 font-medium">Product</th><th className="pb-3 pr-4 font-medium">Type</th><th className="pb-3 pr-4 text-right font-medium">Change</th><th className="pb-3 pr-4 text-right font-medium">Balance</th><th className="pb-3 pr-4 font-medium">Reason</th><th className="pb-3 font-medium">Recorded by</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((item) => <tr key={item._id}><td className="whitespace-nowrap py-3 pr-4 text-slate-600">{formatDhakaDate(item.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</td><td className="py-3 pr-4"><p className="font-medium text-ink">{item.productName}</p><p className="text-xs text-muted">{item.sku}</p></td><td className="py-3 pr-4 text-slate-600">{{ initial_stock: 'Opening stock', stock_in: 'Stock in', sale: 'Sale', sale_return: 'Return', sale_void: 'Void', manual_adjustment: 'Manual adjustment' }[item.type] || item.type}</td><td className={`py-3 pr-4 text-right font-medium ${item.quantityChange > 0 ? 'text-teal-700' : 'text-rose-700'}`}>{item.quantityChange > 0 ? '+' : ''}{item.quantityChange}</td><td className="py-3 pr-4 text-right text-slate-700">{item.balanceAfter}</td><td className="py-3 pr-4 text-slate-600">{item.reason}</td><td className="py-3 text-slate-600">{item.performedBy}</td></tr>)}</tbody></table></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted"><span>{data.total} movement{data.total === 1 ? '' : 's'}</span><Pagination page={data.page} pages={data.pages} onChange={setPage} /></div>
      </>}
    </Panel>
  </div>;
}
