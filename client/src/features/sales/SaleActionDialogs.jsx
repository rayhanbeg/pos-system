import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../components/ui/Button.jsx';
import { useCollectSaleDueMutation, useReturnSaleMutation, useVoidSaleMutation } from '../../app/services/api.js';
import { useIdempotentSaleAction } from './useIdempotentSaleAction.js';

const paymentOptions = <><option value="cash">Cash</option><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="card">Card</option></>;
const fieldClass = 'mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';
const methodSchema = z.enum(['cash', 'bkash', 'nagad', 'card']);

function DialogShell({ title, description, onClose, canClose = true, children }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/30 p-4"><section role="dialog" aria-modal="true" aria-labelledby="sale-action-title" className="my-4 w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6"><h2 id="sale-action-title" className="text-lg font-semibold text-ink">{title}</h2><p className="mt-1 text-sm text-muted">{description}</p>{children}<div className="mt-5 flex justify-end border-t border-slate-100 pt-4"><Button type="button" variant="secondary" disabled={!canClose} onClick={onClose}>Close</Button></div></section></div>;
}

export function ReturnDialog({ sale, onClose }) {
  const [quantities, setQuantities] = useState({});
  const [localError, setLocalError] = useState('');
  const [returnSale, state] = useReturnSaleMutation();
  const action = useIdempotentSaleAction(returnSale, sale.id, 'return');
  const schema = z.object({ reason: z.string().trim().min(1, 'Enter a return reason').max(240), refundMethod: methodSchema });
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { reason: '', refundMethod: 'cash' } });
  async function submit(values) {
    const items = sale.items.map((item, saleItemIndex) => ({ saleItemIndex, quantity: Number(quantities[saleItemIndex] || 0) })).filter(({ quantity }) => quantity > 0);
    if (!items.length) { setLocalError('Enter a return quantity for at least one item.'); return; }
    setLocalError('');
    try { await action.execute({ items, ...values }); onClose(); }
    catch { /* Keep ambiguous requests locked so they can be retried with the same key. */ }
  }
  const error = state.error?.data?.message || (action.uncertain ? 'The return could not be confirmed. Retry the same request.' : '');
  return <DialogShell title="Return items" description="Returned value is calculated from the original sale snapshots. Outstanding due is reduced before any refund." onClose={onClose} canClose={!action.uncertain}>
    <form className="mt-5 space-y-4" onSubmit={handleSubmit(submit)} noValidate>
      <div className="max-h-60 space-y-2 overflow-y-auto">{sale.items.map((item, index) => {
        const remaining = Math.max(0, item.quantity - (item.returnedQuantity || 0));
        return <label key={`${item.sku}-${index}`} className="grid grid-cols-[1fr_120px] items-center gap-3 rounded-lg bg-slate-50 p-3"><span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{item.name}</span><span className="text-xs text-muted">{item.sku} · {remaining} remaining</span></span><input aria-label={`Return quantity for ${item.name}`} type="number" min="0" max={remaining} step="0.001" disabled={action.uncertain || remaining <= 0} value={quantities[index] || ''} onChange={(event) => setQuantities((current) => ({ ...current, [index]: event.target.value }))} className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" /></label>;
      })}</div>
      <label className="block text-sm font-medium text-slate-700">Reason<input disabled={action.uncertain} className={fieldClass} {...register('reason')} />{errors.reason && <span className="mt-1 block text-xs text-rose-600">{errors.reason.message}</span>}</label>
      <label className="block text-sm font-medium text-slate-700">Refund method<select disabled={action.uncertain} className={fieldClass} {...register('refundMethod')}>{paymentOptions}</select></label>
      {(localError || error) && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{localError || error}</p>}
      {action.uncertain ? <Button type="button" disabled={state.isLoading} onClick={() => action.retry().catch(() => {})}>{state.isLoading ? 'Retrying…' : 'Retry return'}</Button> : <Button type="submit" disabled={state.isLoading}>{state.isLoading ? 'Recording return…' : 'Record return'}</Button>}
    </form>
  </DialogShell>;
}

const dueSchema = z.object({
  amount: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, 'Enter a valid amount in taka').transform((value) => Math.round(Number(value) * 100)),
  method: methodSchema,
  reference: z.string().trim().max(100),
});

export function DueCollectionDialog({ sale, onClose }) {
  const [collectDue, state] = useCollectSaleDueMutation();
  const action = useIdempotentSaleAction(collectDue, sale.id, 'due-collection');
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(dueSchema), defaultValues: { amount: (sale.duePaisa / 100).toFixed(2), method: 'cash', reference: '' } });
  async function submit(values) {
    try { await action.execute({ amountPaisa: values.amount, method: values.method, reference: values.reference }); onClose(); }
    catch { /* Keep ambiguous requests locked so they can be retried with the same key. */ }
  }
  const error = state.error?.data?.message || (action.uncertain ? 'The collection could not be confirmed. Retry the same request.' : '');
  return <DialogShell title="Collect due" description={`Outstanding balance: ৳${(sale.duePaisa / 100).toFixed(2)}`} onClose={onClose} canClose={!action.uncertain}>
    <form className="mt-5 space-y-4" onSubmit={handleSubmit(submit)} noValidate>
      <label className="block text-sm font-medium text-slate-700">Amount received (৳)<input type="number" min="0.01" max={(sale.duePaisa / 100).toFixed(2)} step="0.01" disabled={action.uncertain} className={fieldClass} {...register('amount')} />{errors.amount && <span className="mt-1 block text-xs text-rose-600">{errors.amount.message}</span>}</label>
      <label className="block text-sm font-medium text-slate-700">Method<select disabled={action.uncertain} className={fieldClass} {...register('method')}>{paymentOptions}</select></label>
      <label className="block text-sm font-medium text-slate-700">Reference (optional)<input disabled={action.uncertain} className={fieldClass} {...register('reference')} /></label>
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {action.uncertain ? <Button type="button" disabled={state.isLoading} onClick={() => action.retry().catch(() => {})}>{state.isLoading ? 'Retrying…' : 'Retry collection'}</Button> : <Button type="submit" disabled={state.isLoading}>{state.isLoading ? 'Recording payment…' : 'Record collection'}</Button>}
    </form>
  </DialogShell>;
}

const voidSchema = z.object({ reason: z.string().trim().min(1, 'Enter a void reason').max(240), refundMethod: methodSchema });

export function VoidSaleDialog({ sale, onClose }) {
  const [voidSale, state] = useVoidSaleMutation();
  const action = useIdempotentSaleAction(voidSale, sale.id, 'void');
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(voidSchema), defaultValues: { reason: '', refundMethod: 'cash' } });
  async function submit(values) {
    try { await action.execute(values); onClose(); }
    catch { /* Keep ambiguous requests locked so they can be retried with the same key. */ }
  }
  const error = state.error?.data?.message || (action.uncertain ? 'The void could not be confirmed. Retry the same request.' : '');
  return <DialogShell title="Void sale" description="This permanently marks the sale voided, restores its remaining items and applies any due reduction or refund. The invoice remains in history." onClose={onClose} canClose={!action.uncertain}>
    <form className="mt-5 space-y-4" onSubmit={handleSubmit(submit)} noValidate>
      <label className="block text-sm font-medium text-slate-700">Reason<textarea rows="3" disabled={action.uncertain} className={fieldClass} {...register('reason')} />{errors.reason && <span className="mt-1 block text-xs text-rose-600">{errors.reason.message}</span>}</label>
      <label className="block text-sm font-medium text-slate-700">Refund method<select disabled={action.uncertain} className={fieldClass} {...register('refundMethod')}>{paymentOptions}</select></label>
      {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {action.uncertain ? <Button type="button" disabled={state.isLoading} onClick={() => action.retry().catch(() => {})}>{state.isLoading ? 'Retrying…' : 'Retry void'}</Button> : <Button type="submit" disabled={state.isLoading}>{state.isLoading ? 'Voiding…' : 'Confirm void'}</Button>}
    </form>
  </DialogShell>;
}
