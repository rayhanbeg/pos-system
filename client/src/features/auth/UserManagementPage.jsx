import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useCreateUserMutation, useGetUsersQuery, useResetUserPasswordMutation, useUpdateUserMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';

const createSchema = z.object({ name: z.string().trim().min(1, 'Enter a name').max(80), email: z.email('Enter a valid email address'), role: z.enum(['admin', 'cashier']) });

function UserRow({ user, onUpdate, onReset, working }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  const dirty = name !== user.name || role !== user.role;
  return <tr className="border-t border-slate-100 align-top">
    <td className="px-3 py-3"><input aria-label={`Name for ${user.email}`} className="w-full rounded-lg border-slate-300 text-sm" value={name} onChange={(event) => setName(event.target.value)} /></td>
    <td className="px-3 py-3 text-sm text-slate-600">{user.email}</td>
    <td className="px-3 py-3"><select aria-label={`Role for ${user.email}`} className="rounded-lg border-slate-300 text-sm" value={role} onChange={(event) => setRole(event.target.value)}><option value="admin">Admin</option><option value="cashier">Cashier</option></select></td>
    <td className="px-3 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${user.active ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{user.active ? 'Active' : 'Inactive'}</span>{user.mustChangePassword && <p className="mt-1 text-xs text-amber-800">Must change password</p>}</td>
    <td className="px-3 py-3"><div className="flex flex-wrap gap-2">
      {dirty && <Button className="min-h-8 px-3" disabled={working || !name.trim()} onClick={() => onUpdate(user.id, { name: name.trim(), role })}>Save</Button>}
      <Button variant="secondary" className="min-h-8 px-3" disabled={working} onClick={() => onUpdate(user.id, { active: !user.active })}>{user.active ? 'Deactivate' : 'Activate'}</Button>
      <Button variant="secondary" className="min-h-8 px-3" disabled={working || !user.active} onClick={() => onReset(user.id)}>Reset password</Button>
    </div></td>
  </tr>;
}

export function UserManagementPage() {
  const usersQuery = useGetUsersQuery();
  const [createUser, createState] = useCreateUserMutation();
  const [updateUser, updateState] = useUpdateUserMutation();
  const [resetPassword, resetState] = useResetUserPasswordMutation();
  const [temporary, setTemporary] = useState(null);
  const [actionError, setActionError] = useState('');
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(createSchema), defaultValues: { name: '', email: '', role: 'cashier' } });
  async function onCreate(values) {
    setActionError(''); setTemporary(null);
    try {
      const result = await createUser(values).unwrap();
      setTemporary({ email: result.user.email, password: result.temporaryPassword });
      reset();
    } catch (error) { setActionError(error.data?.message || 'Could not create the account.'); }
  }
  async function onUpdate(id, body) {
    setActionError('');
    try { await updateUser({ id, ...body }).unwrap(); } catch (error) { setActionError(error.data?.message || 'Could not update the account.'); }
  }
  async function onReset(id) {
    setActionError(''); setTemporary(null);
    try {
      const result = await resetPassword(id).unwrap();
      setTemporary({ email: result.user.email, password: result.temporaryPassword });
    } catch (error) { setActionError(error.data?.message || 'Could not reset the password.'); }
  }
  const working = createState.isLoading || updateState.isLoading || resetState.isLoading;
  const input = 'mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';
  return <section>
    <h1 className="text-2xl font-semibold text-ink">User management</h1><p className="mt-1 text-sm text-muted">Manage administrator and cashier accounts. Temporary passwords are shown once.</p>
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-ink">Create user</h2>
      <form className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={handleSubmit(onCreate)} noValidate>
        <label className="text-sm font-medium text-slate-700">Name<input className={input} {...register('name')} />{errors.name && <span className="mt-1 block text-xs text-rose-600">{errors.name.message}</span>}</label>
        <label className="text-sm font-medium text-slate-700">Email<input className={input} type="email" {...register('email')} />{errors.email && <span className="mt-1 block text-xs text-rose-600">{errors.email.message}</span>}</label>
        <label className="text-sm font-medium text-slate-700">Role<select className={input} {...register('role')}><option value="cashier">Cashier</option><option value="admin">Admin</option></select></label>
        <div className="flex items-end"><Button type="submit" className="w-full" disabled={working}>{createState.isLoading ? 'Creating...' : 'Create account'}</Button></div>
      </form>
      <p className="mt-3 text-xs text-muted">A temporary password is generated securely. The new user must change it when they sign in.</p>
    </div>
    {temporary && <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4" role="status"><p className="font-medium text-emerald-900">Temporary password for {temporary.email}</p><p className="mt-1 select-all break-all font-mono text-sm text-emerald-900">{temporary.password}</p><p className="mt-1 text-xs text-emerald-800">Copy this now. It will not be shown again.</p></div>}
    {actionError && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{actionError}</p>}
    <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-4 font-semibold text-ink">Shop users</h2>
      {usersQuery.isLoading ? <LoadingState label="Loading users..." /> : usersQuery.isError ? <ErrorState message="Could not load shop users." onRetry={usersQuery.refetch} /> : usersQuery.data.items.length === 0 ? <EmptyState title="No users found" description="Create an account to add shop staff." /> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left"><thead><tr className="text-xs uppercase tracking-wide text-muted"><th className="px-3 pb-2">Name</th><th className="px-3 pb-2">Email</th><th className="px-3 pb-2">Role</th><th className="px-3 pb-2">Status</th><th className="px-3 pb-2">Actions</th></tr></thead><tbody>{usersQuery.data.items.map((user) => <UserRow key={user.id} user={user} onUpdate={onUpdate} onReset={onReset} working={working} />)}</tbody></table></div>}
    </div>
  </section>;
}
