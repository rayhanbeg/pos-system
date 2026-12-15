import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Navigate } from 'react-router-dom';
import { Store } from 'lucide-react';
import { useGetSessionQuery, useLoginMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { loginSchema } from './authSchema.js';

export function LoginPage() {
  const { data, isLoading: isSessionLoading, isError: sessionError, error: sessionErrorDetail, refetch } = useGetSessionQuery();
  const [login, { isLoading, error }] = useLoginMutation();
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  useEffect(() => { if (data?.user) window.location.replace('/'); }, [data]);
  if (isSessionLoading) return <LoadingState label="Loading sign in…" />;
  if (sessionError && sessionErrorDetail?.status !== 401) return <ErrorState message="Could not connect to the POS server. Check that it is running, then retry." onRetry={refetch} />;
  if (data?.user) return <LoadingState label="Opening your workspace…" />;
  async function onSubmit(values) {
    try { await login(values).unwrap(); window.location.assign('/'); } catch { /* Error is rendered below. */ }
  }
  const message = error?.data?.message || (error ? 'Sign in failed. Check your email and password.' : '');
  return <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
    <div className="w-full max-w-md">
      <div className="mb-7 flex items-center justify-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-accent"><Store /></span><div><p className="text-lg font-semibold text-ink">Counterpoint POS</p><p className="text-sm text-muted">Secure shop sign in</p></div></div>
      <section className="rounded-xl border border-slate-200 bg-white p-7">
        <h1 className="text-xl font-semibold text-ink">Welcome back</h1><p className="mt-1 text-sm text-muted">Sign in with your shop account.</p>
        <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="block text-sm font-medium text-slate-700">Email<input className="mt-1.5 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" type="email" autoComplete="username" {...register('email')} />{errors.email && <span className="mt-1 block text-xs text-rose-600">{errors.email.message}</span>}</label>
          <label className="block text-sm font-medium text-slate-700">Password<input className="mt-1.5 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" type="password" autoComplete="current-password" {...register('password')} />{errors.password && <span className="mt-1 block text-xs text-rose-600">{errors.password.message}</span>}</label>
          {message && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{message}</p>}
          <Button type="submit" className="w-full" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </section>
      <p className="mt-5 text-center text-xs text-muted">Accounts are managed by your shop administrator.</p>
    </div>
  </main>;
}
