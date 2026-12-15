import { zodResolver } from '@hookform/resolvers/zod';
import { Store } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useCompleteSetupMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { setupFormSchema } from './passwordSchemas.js';

export function SetupPage() {
  const [completeSetup, { isLoading, error }] = useCompleteSetupMutation();
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(setupFormSchema), defaultValues: { name: '', email: '', password: '', confirmPassword: '' } });
  async function onSubmit(values) {
    try {
      await completeSetup(values).unwrap();
      window.location.replace('/login');
    } catch { /* The API error is shown below. */ }
  }
  const input = 'mt-1.5 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';
  return <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
    <div className="w-full max-w-md">
      <div className="mb-7 flex items-center justify-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-accent"><Store /></span><div><p className="text-lg font-semibold text-ink">Counterpoint POS</p><p className="text-sm text-muted">Secure shop setup</p></div></div>
      <section className="rounded-xl border border-slate-200 bg-white p-7">
        <h1 className="text-xl font-semibold text-ink">Create Admin Account</h1><p className="mt-1 text-sm text-muted">Set up the first administrator for this shop.</p>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="block text-sm font-medium text-slate-700">Name<input className={input} autoComplete="name" {...register('name')} />{errors.name && <span className="mt-1 block text-xs text-rose-600">{errors.name.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">Email<input className={input} type="email" autoComplete="username" {...register('email')} />{errors.email && <span className="mt-1 block text-xs text-rose-600">{errors.email.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">Password<input className={input} type="password" autoComplete="new-password" {...register('password')} />{errors.password && <span className="mt-1 block text-xs text-rose-600">{errors.password.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">Confirm password<input className={input} type="password" autoComplete="new-password" {...register('confirmPassword')} />{errors.confirmPassword && <span className="mt-1 block text-xs text-rose-600">{errors.confirmPassword.message}</span>}</label>
          <p className="text-xs text-muted">Use at least 6 characters.</p>
          {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error.data?.message || 'Could not create the administrator. Setup may already be complete.'}</p>}
          <Button type="submit" className="w-full" disabled={isLoading}>{isLoading ? 'Creating account...' : 'Create admin account'}</Button>
        </form>
      </section>
    </div>
  </main>;
}
