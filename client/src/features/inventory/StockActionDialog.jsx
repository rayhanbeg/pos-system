import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../components/ui/Button.jsx';

const schema = z.object({ quantity: z.coerce.number().positive('Quantity must be greater than zero').finite(), direction: z.enum(['increase', 'decrease']), reason: z.string().trim().min(1, 'Enter a reason').max(240) });

export function StockActionDialog({ product, mode, onClose, onSave, isSaving, error }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { quantity: '', direction: 'increase', reason: '' } });
  const isAdjustment = mode === 'adjust';
  return <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/30 p-4">
    <section role="dialog" aria-modal="true" aria-labelledby="stock-dialog-title" className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
      <h2 id="stock-dialog-title" className="text-lg font-semibold text-ink">{isAdjustment ? 'Manual stock adjustment' : 'Stock in'}</h2><p className="mt-1 text-sm text-muted">{product.name} · Current stock: {product.stock} {product.unit}</p>
      <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSave)} noValidate>
        {isAdjustment && <label className="block text-sm font-medium text-slate-700">Adjustment direction<select className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" {...register('direction')}><option value="increase">Increase stock</option><option value="decrease">Decrease stock</option></select></label>}
        <label className="block text-sm font-medium text-slate-700">Quantity<input type="number" min="0" step="any" className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" {...register('quantity')} />{errors.quantity && <span className="mt-1 block text-xs text-rose-600">{errors.quantity.message}</span>}</label>
        <label className="block text-sm font-medium text-slate-700">Reason<input maxLength="240" className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" placeholder={isAdjustment ? 'e.g. Damaged items removed' : 'e.g. Supplier delivery'} {...register('reason')} />{errors.reason && <span className="mt-1 block text-xs text-rose-600">{errors.reason.message}</span>}</label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : isAdjustment ? 'Save adjustment' : 'Record stock-in'}</Button></div>
      </form>
    </section>
  </div>;
}
