import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, X } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { productSchema, paisaToTakaInput } from './productSchema.js';
import { apiUrl, getCloudinaryCloudName } from '../../utils/apiUrl.js';

const fieldClass = 'mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';

async function uploadImage(file) {
  const signatureResponse = await fetch(apiUrl('/cloudinary/signature'), { method: 'POST', credentials: 'include' });
  const signature = await signatureResponse.json();
  if (!signatureResponse.ok) throw new Error(signature.message || 'Could not prepare image upload');
  const formData = new FormData();
  formData.append('file', file);
  for (const key of ['apiKey', 'timestamp', 'folder', 'publicId', 'overwrite', 'signature']) {
    const fieldName = { apiKey: 'api_key', publicId: 'public_id' }[key] || key;
    formData.append(fieldName, signature[key]);
  }
  const cloudName = getCloudinaryCloudName(signature.cloudName);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: formData });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || 'Image upload failed');
  return result.secure_url;
}

export function ProductForm({ categories, product, onCancel, onSave, isSaving, saveError }) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const { register, handleSubmit, setValue, setError, watch, formState: { errors } } = useForm({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name || '', sku: product?.sku || '', barcode: product?.barcode || '', category: product?.category?._id || product?.category?.id || product?.category || '',
      brand: product?.brand || '', unit: product?.unit || 'pcs', purchasePrice: paisaToTakaInput(product?.purchasePricePaisa),
      sellingPrice: paisaToTakaInput(product?.sellingPricePaisa), lowStockLimit: product?.lowStockLimit ?? 0,
      quantity: product?.stock ?? 0, quantityReason: '', imageUrl: product?.imageUrl || '', active: product?.active ?? true,
    },
  });
  const imageUrl = watch('imageUrl');
  const quantity = watch('quantity');
  const quantityChanged = Boolean(product) && Number(quantity) !== product.stock;
  function submit(values) {
    if (product && Number(values.quantity) !== product.stock && !values.quantityReason.trim()) {
      setError('quantityReason', { type: 'manual', message: 'Enter a reason for this stock adjustment.' });
      return;
    }
    onSave(values);
  }
  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setUploadError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setUploadError('Choose a JPG, PNG or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadError('Image must be 5 MB or smaller.'); return; }
    setIsUploading(true);
    try { setValue('imageUrl', await uploadImage(file), { shouldDirty: true, shouldValidate: true }); }
    catch (error) { setUploadError(error.message); }
    finally { setIsUploading(false); }
  }
  const input = (name, label, options = {}) => <label className="block text-sm font-medium text-slate-700">{label}<input className={fieldClass} {...register(name)} {...options} />{errors[name] && <span className="mt-1 block text-xs text-rose-600">{errors[name].message}</span>}</label>;
  return <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-950/30 p-4 sm:items-center">
    <section role="dialog" aria-modal="true" aria-labelledby="product-form-title" className="my-4 w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-5 flex items-start justify-between"><div><h2 id="product-form-title" className="text-lg font-semibold text-ink">{product ? 'Edit product' : 'Add product'}</h2><p className="mt-1 text-sm text-muted">Prices are entered in taka and stored in paisa.</p></div><button type="button" aria-label="Close" className="rounded p-1 text-muted hover:bg-slate-100" onClick={onCancel}><X size={18} /></button></div>
      <form className="space-y-5" onSubmit={handleSubmit(submit)} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {input('name', 'Product name')}{input('sku', 'SKU')}{input('barcode', 'Barcode', { inputMode: 'numeric' })}
          <label className="block text-sm font-medium text-slate-700">Category<select className={fieldClass} {...register('category')}><option value="">Choose a category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select>{errors.category && <span className="mt-1 block text-xs text-rose-600">{errors.category.message}</span>}</label>
          {input('brand', 'Brand')}{input('unit', 'Unit (e.g. pcs, kg)')}
          {input('purchasePrice', 'Purchase price (৳)', { inputMode: 'decimal' })}{input('sellingPrice', 'Selling price (৳)', { inputMode: 'decimal' })}
          <div>{input('quantity', 'Quantity', { type: 'number', min: 0, step: 'any' })}<p className="mt-1 text-xs text-muted">{product ? 'Current stock quantity.' : 'Recorded as opening stock when the product is created.'}</p></div>
          {quantityChanged && <label className="block text-sm font-medium text-slate-700">Reason for quantity change<input className={fieldClass} {...register('quantityReason')} />{errors.quantityReason && <span className="mt-1 block text-xs text-rose-600">{errors.quantityReason.message}</span>}</label>}
          {input('lowStockLimit', 'Low-stock limit', { type: 'number', min: 0, step: 'any' })}
          <div className="flex items-end pb-2"><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="rounded border-slate-300 text-accent focus:ring-accent" {...register('active')} />Active product</label></div>
        </div>
        <div><p className="mb-2 text-sm font-medium text-slate-700">Product image</p><input type="hidden" {...register('imageUrl')} /><div className="flex items-center gap-4">{imageUrl ? <img src={imageUrl} alt="Product preview" className="h-16 w-16 rounded-lg border border-slate-200 object-cover" /> : <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400"><ImagePlus /></span>}<label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{isUploading ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={isUploading} onChange={handleFile} /></label>{imageUrl && <button type="button" className="text-sm text-rose-700" onClick={() => setValue('imageUrl', '', { shouldDirty: true })}>Remove image</button>}</div><p className="mt-2 text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>{uploadError && <p role="alert" className="mt-2 text-sm text-rose-700">{uploadError}</p>}</div>
        {saveError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{saveError}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={isSaving || isUploading}>{isSaving ? 'Saving…' : product ? 'Save changes' : 'Add product'}</Button></div>
      </form>
    </section>
  </div>;
}
