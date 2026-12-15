import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useChangePasswordMutation, useGetSessionQuery } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { changePasswordFormSchema } from './passwordSchemas.js';

export function AccountPage() {
  const { data } = useGetSessionQuery();
  const [changePassword, { isLoading, error }] = useChangePasswordMutation();
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(changePasswordFormSchema), defaultValues: { currentPassword: '', password: '', confirmPassword: '' } });
  async function onSubmit(values) {
    try {
      await changePassword(values).unwrap();
      reset();
      window.location.replace('/login');
    } catch { /* The API error is shown below. */ }
  }
  const input = 'mt-1.5 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';
  return <section className="max-w-xl">
    <h1 className="text-2xl font-semibold text-ink">Profile and account</h1><p className="mt-1 text-sm text-muted">Signed in as {data?.user?.name} ({data?.user?.email}). Change your password here.</p>
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-ink">Change password</h2>
      {data?.user?.mustChangePassword && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Your temporary password must be changed before you can continue.</p>}
      <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="block text-sm font-medium text-slate-700">Current password<input className={input} type="password" autoComplete="current-password" {...register('currentPassword')} />{errors.currentPassword && <span className="mt-1 block text-xs text-rose-600">{errors.currentPassword.message}</span>}</label>
        <label className="block text-sm font-medium text-slate-700">New password<input className={input} type="password" autoComplete="new-password" {...register('password')} />{errors.password && <span className="mt-1 block text-xs text-rose-600">{errors.password.message}</span>}</label>
        <label className="block text-sm font-medium text-slate-700">Confirm new password<input className={input} type="password" autoComplete="new-password" {...register('confirmPassword')} />{errors.confirmPassword && <span className="mt-1 block text-xs text-rose-600">{errors.confirmPassword.message}</span>}</label>
        <p className="text-xs text-muted">Use at least 6 characters. Changing it signs out other sessions.</p>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error.data?.message || 'Could not change the password.'}</p>}
        <Button type="submit" disabled={isLoading}>{isLoading ? 'Saving...' : 'Change password'}</Button>
      </form>
    </div>
  </section>;
}
