import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGetSaleQuery, useGetSessionQuery } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';
import { DueCollectionDialog, ReturnDialog, VoidSaleDialog } from './SaleActionDialogs.jsx';

const statusText = { completed: 'Completed', partially_returned: 'Partially returned', returned: 'Returned', voided: 'Voided' };

function methodName(method) { return method === 'bkash' ? 'bKash' : method[0].toUpperCase() + method.slice(1); }

export function SaleDetailPage() {
  const { id } = useParams();
  const { data: session } = useGetSessionQuery();
  const { currentData, isLoading, isFetching, isError, error, refetch } = useGetSaleQuery(id);
  const [dialog, setDialog] = useState('');
  if (isLoading || isFetching) return <LoadingState label="Loading sale details…" />;
  if (isError) return <ErrorState message={error?.data?.message || 'Could not load this sale.'} onRetry={refetch} />;
  const sale = currentData?.sale;
  if (!sale) return <ErrorState message="Sale not found." />;
  const isAdmin = session?.user?.role === 'admin';
  const isOwner = String(sale.cashier) === String(session?.user?.id);
  const canAct = isAdmin || isOwner;
  const returnable = sale.status === 'completed' || sale.status === 'partially_returned';

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Sales history</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{sale.invoiceNumber}</h1><p className="mt-1 text-sm text-muted">{formatDhakaDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })} · {sale.cashierName || '—'}</p></div><div className="flex flex-wrap gap-2"><Link to="/sales" className="inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sales history</Link><Link to={`/invoices/${sale.id}`} className="inline-flex min-h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-teal-800">Reprint invoice</Link></div></div>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        <Panel title="Sale items" description={sale.customerName ? `Customer: ${sale.customerName}${sale.customerPhone ? ` · ${sale.customerPhone}` : ''}` : 'Walk-in customer'}>
          <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Product</th><th className="pb-3 pr-4 text-right font-medium">Sold</th><th className="pb-3 pr-4 text-right font-medium">Returned</th><th className="pb-3 pr-4 text-right font-medium">Price</th><th className="pb-3 text-right font-medium">Line total</th></tr></thead><tbody className="divide-y divide-slate-100">{sale.items.map((item, index) => <tr key={`${item.sku}-${index}`}><td className="py-3 pr-4"><p className="font-medium text-ink">{item.name}</p><p className="text-xs text-muted">{item.sku}</p></td><td className="py-3 pr-4 text-right text-slate-700">{item.quantity} {item.unit || ''}</td><td className="py-3 pr-4 text-right text-slate-700">{item.returnedQuantity || 0} {item.unit || ''}</td><td className="py-3 pr-4 text-right text-slate-700">{formatMoney(item.sellingPricePaisa)}</td><td className="py-3 text-right font-medium text-ink">{formatMoney(item.lineTotalPaisa)}</td></tr>)}</tbody></table></div>
        </Panel>

        <Panel title="Payment activity">
          <div className="space-y-2">{(sale.payments || []).map((payment, index) => <div key={`payment-${index}`} className="flex justify-between gap-3 text-sm"><span className="text-slate-600">{methodName(payment.method)}{payment.reference ? ` · ${payment.reference}` : ''}</span><span>{formatMoney(payment.amountPaisa)}</span></div>)}
            {(sale.dueCollections || []).map((collection, index) => <div key={`collection-${index}`} className="flex justify-between gap-3 text-sm"><span className="text-slate-600">Due collected · {methodName(collection.method)}{collection.reference ? ` · ${collection.reference}` : ''}<small className="block text-xs text-muted">{formatDhakaDate(collection.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</small></span><span>{formatMoney(collection.amountPaisa)}</span></div>)}
            {!(sale.payments || []).length && !(sale.dueCollections || []).length && <p className="text-sm text-muted">No payments recorded.</p>}
          </div>
        </Panel>

        <Panel title="Returns and voids">
          {(sale.returns || []).length === 0 && !sale.voidRecord ? <p className="text-sm text-muted">No returns or voids recorded.</p> : <div className="space-y-4">{(sale.returns || []).map((record, index) => <div key={`return-${index}`} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-ink">Return · {formatDhakaDate(record.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</p><p className="text-sm font-semibold">{formatMoney(record.valuePaisa)}</p></div><p className="mt-1 text-sm text-slate-600">{record.reason}</p><p className="mt-1 text-xs text-muted">Due reduced {formatMoney(record.dueReductionPaisa)} · Refunded {formatMoney(record.refundPaisa)}{record.refundPaisa > 0 ? ` via ${methodName(record.refundMethod)}` : ''}</p><ul className="mt-2 space-y-1 text-xs text-slate-600">{record.items.map((item, itemIndex) => <li key={itemIndex}>{item.name} · {item.quantity} returned · {formatMoney(item.valuePaisa)}</li>)}</ul></div>)}{sale.voidRecord && <div className="rounded-lg border border-rose-200 bg-rose-50 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-medium text-rose-900">Voided · {formatDhakaDate(sale.voidRecord.voidedAt, { dateStyle: 'medium', timeStyle: 'short' })}</p><p className="text-sm font-semibold text-rose-900">{formatMoney(sale.voidRecord.valuePaisa)}</p></div><p className="mt-1 text-sm text-rose-800">{sale.voidRecord.reason}</p><p className="mt-1 text-xs text-rose-700">Due reduced {formatMoney(sale.voidRecord.dueReductionPaisa)} · Refunded {formatMoney(sale.voidRecord.refundPaisa)}</p></div>}</div>}
        </Panel>
      </div>

      <aside className="space-y-4">
        <Panel title="Sale summary">
          <div className="space-y-2 text-sm"><div className="flex justify-between"><span className="text-muted">Status</span><span className="font-medium">{statusText[sale.status] || sale.status}</span></div><div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{formatMoney(sale.subtotalPaisa)}</span></div><div className="flex justify-between"><span className="text-muted">Discount</span><span>−{formatMoney(sale.discountPaisa)}</span></div><div className="flex justify-between"><span className="text-muted">VAT</span><span>{formatMoney(sale.vatPaisa)}</span></div><div className="flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total</span><span>{formatMoney(sale.totalPaisa)}</span></div><div className="flex justify-between"><span className="text-muted">Current paid</span><span>{formatMoney(sale.paidPaisa)}</span></div><div className="flex justify-between"><span className="text-muted">Outstanding due</span><span className={sale.duePaisa ? 'font-semibold text-amber-700' : ''}>{formatMoney(sale.duePaisa)}</span></div><div className="flex justify-between"><span className="text-muted">Refunded</span><span>{formatMoney(sale.refundedPaisa || 0)}</span></div></div>
          {sale.customer && <Link to={`/customers/${sale.customer}`} className="mt-4 inline-block text-sm font-semibold text-accent hover:underline">Open customer account</Link>}
          {canAct && <div className="mt-5 grid gap-2 border-t border-slate-100 pt-4">{returnable && <Button variant="secondary" onClick={() => setDialog('return')}>Return items</Button>}{sale.duePaisa > 0 && sale.status !== 'voided' && <Button variant="secondary" onClick={() => setDialog('collect')}>Collect due</Button>}{isAdmin && sale.status !== 'voided' && sale.status !== 'returned' && <Button variant="secondary" className="text-rose-700" onClick={() => setDialog('void')}>Void sale</Button>}</div>}
        </Panel>
      </aside>
    </div>
    {dialog === 'return' && <ReturnDialog sale={sale} onClose={() => setDialog('')} />}
    {dialog === 'collect' && <DueCollectionDialog sale={sale} onClose={() => setDialog('')} />}
    {dialog === 'void' && <VoidSaleDialog sale={sale} onClose={() => setDialog('')} />}
  </div>;
}
