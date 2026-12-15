import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus } from 'lucide-react';
import { useGetShopSettingsQuery, useUpdateShopSettingsMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { settingsSchema } from './settingsSchema.js';
import { apiUrl, getCloudinaryCloudName } from '../../utils/apiUrl.js';

const inputClass = 'mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';

async function uploadShopLogo(file) {
  const signedResponse = await fetch(apiUrl('/settings/shop-logo-signature'), { method: 'POST', credentials: 'include' });
  const signature = await signedResponse.json();
  if (!signedResponse.ok) throw new Error(signature.message || 'Could not prepare logo upload');
  const form = new FormData();
  form.append('file', file);
  for (const [key, name] of [['apiKey', 'api_key'], ['timestamp', 'timestamp'], ['folder', 'folder'], ['publicId', 'public_id'], ['overwrite', 'overwrite'], ['signature', 'signature']]) form.append(name, signature[key]);
  const cloudName = getCloudinaryCloudName(signature.cloudName);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body: form });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || 'Logo upload failed');
  return result.secure_url;
}

export function SettingsPage() {
  const { data, isLoading, isError, error, refetch } = useGetShopSettingsQuery();
  const [saveSettings, saveState] = useUpdateShopSettingsMutation();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({ resolver: zodResolver(settingsSchema), defaultValues: { name: '', logoUrl: '', address: '', phone: '', vatRate: '0', invoicePrefix: 'INV', footer: '', defaultPaperSize: 'a4' } });
  const logoUrl = watch('logoUrl');

  useEffect(() => {
    if (!data?.settings) return;
    const { vatBasisPoints, ...settings } = data.settings;
    reset({ ...settings, vatRate: (vatBasisPoints / 100).toFixed(2) });
  }, [data, reset]);

  async function save(values) {
    setSaved(false);
    try {
      await saveSettings(values).unwrap();
      setSaved(true);
    } catch { /* The mutation error is displayed in the form. */ }
  }

  async function onLogoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setUploadError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setUploadError('Choose a JPG, PNG or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setUploadError('Logo must be 5 MB or smaller.'); return; }
    setUploading(true);
    try { setValue('logoUrl', await uploadShopLogo(file), { shouldDirty: true, shouldValidate: true }); }
    catch (uploadFailure) { setUploadError(uploadFailure.message); }
    finally { setUploading(false); }
  }

  if (isLoading) return <LoadingState label="Loading shop settings…" />;
  if (isError) return <ErrorState message={error?.data?.message || 'Could not load shop settings.'} onRetry={refetch} />;

  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Administration</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Shop settings</h1><p className="mt-1 text-sm text-muted">These details appear on new invoices.</p></div>
    <Panel className="max-w-3xl">
      <form className="space-y-5" onSubmit={handleSubmit(save)} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">Shop name<input className={inputClass} {...register('name')} />{errors.name && <span className="mt-1 block text-xs text-rose-600">{errors.name.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">Phone<input type="tel" className={inputClass} {...register('phone')} />{errors.phone && <span className="mt-1 block text-xs text-rose-600">{errors.phone.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Address<textarea rows="2" className={inputClass} {...register('address')} />{errors.address && <span className="mt-1 block text-xs text-rose-600">{errors.address.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">VAT rate (%)<input type="number" min="0" max="100" step="0.01" className={inputClass} {...register('vatRate')} />{errors.vatRate && <span className="mt-1 block text-xs text-rose-600">{errors.vatRate.message}</span>}<span className="mt-1 block text-xs text-muted">Used as the default VAT rate on new sales. VAT can be turned off per sale.</span></label>
          <label className="block text-sm font-medium text-slate-700">Invoice prefix<input maxLength="12" className={inputClass} {...register('invoicePrefix')} />{errors.invoicePrefix && <span className="mt-1 block text-xs text-rose-600">{errors.invoicePrefix.message}</span>}<span className="mt-1 block text-xs text-muted">Applies to new invoices only.</span></label>
          <label className="block text-sm font-medium text-slate-700">Default paper size<select className={inputClass} {...register('defaultPaperSize')}><option value="thermal">80mm thermal</option><option value="a4">A4</option></select></label>
          <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Invoice footer<textarea rows="2" maxLength="300" className={inputClass} {...register('footer')} /></label>
        </div>
        <div><p className="mb-2 text-sm font-medium text-slate-700">Shop logo</p><input type="hidden" {...register('logoUrl')} /><div className="flex items-center gap-4">{logoUrl ? <img src={logoUrl} alt="Shop logo preview" className="h-16 max-w-40 rounded-md border border-slate-200 object-contain p-1" /> : <span className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-slate-300 text-slate-400"><ImagePlus /></span>}<label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{uploading ? 'Uploading…' : 'Upload logo'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={onLogoChange} /></label>{logoUrl && <button type="button" className="text-sm text-rose-700" onClick={() => setValue('logoUrl', '', { shouldDirty: true })}>Remove logo</button>}</div><p className="mt-2 text-xs text-muted">JPG, PNG or WebP, up to 5 MB.</p>{uploadError && <p role="alert" className="mt-2 text-sm text-rose-700">{uploadError}</p>}</div>
        {saveState.error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{saveState.error.data?.message || 'Could not save settings.'}</p>}
        {saved && <p role="status" className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Shop settings saved.</p>}
        <div className="flex justify-end border-t border-slate-100 pt-4"><Button type="submit" disabled={saveState.isLoading || uploading}>{saveState.isLoading ? 'Saving…' : 'Save settings'}</Button></div>
      </form>
    </Panel>
  </div>;
}
