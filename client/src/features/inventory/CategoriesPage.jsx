import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useCreateCategoryMutation, useDeleteCategoryMutation, useGetCategoriesQuery, useGetSessionQuery, useUpdateCategoryMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { categorySchema } from './categorySchema.js';

const fieldClass = 'mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent';

function CategoryEditor({ category, onCancel, onSave, isSaving, error }) {
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(categorySchema), defaultValues: { name: category?.name || '', description: category?.description || '' } });
  return <form className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={handleSubmit(onSave)} noValidate>
    <label className="text-sm font-medium text-slate-700">Category name<input className={fieldClass} {...register('name')} />{errors.name && <span className="mt-1 block text-xs text-rose-600">{errors.name.message}</span>}</label>
    <label className="text-sm font-medium text-slate-700">Description<input className={fieldClass} {...register('description')} />{errors.description && <span className="mt-1 block text-xs text-rose-600">{errors.description.message}</span>}</label>
    <div className="flex items-end gap-2"><Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</Button><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button></div>
    {error && <p className="text-sm text-rose-700 sm:col-span-3" role="alert">{error}</p>}
  </form>;
}

export function CategoriesPage() {
  const { data: session } = useGetSessionQuery();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const { data, isLoading, isError, error, refetch } = useGetCategoriesQuery({ q: search, ...(active && { active }), page, limit: 10 });
  const [createCategory, createState] = useCreateCategoryMutation();
  const [updateCategory, updateState] = useUpdateCategoryMutation();
  const [deleteCategory, deleteState] = useDeleteCategoryMutation();
  const isAdmin = session?.user?.role === 'admin';
  const mutationError = createState.error || updateState.error || deleteState.error;

  async function save(values) {
    try {
      if (editing?.id) await updateCategory({ id: editing.id, ...values }).unwrap();
      else await createCategory(values).unwrap();
      setEditing(null);
    } catch { /* Render mutation error in the page. */ }
  }

  async function remove(category) {
    if (!window.confirm(`Delete “${category.name}”?`)) return;
    try { await deleteCategory(category.id).unwrap(); }
    catch { /* Render mutation error in the page. */ }
  }

  async function toggleActive(category) {
    try { await updateCategory({ id: category.id, active: !category.active }).unwrap(); }
    catch { /* Render mutation error in the page. */ }
  }

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Categories</h1><p className="mt-1 text-sm text-muted">Group products so they are easy to find at the counter.</p></div>{isAdmin && !editing && <Button onClick={() => setEditing({})}><Plus size={16} />Add category</Button>}</div>
    <Panel>
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(220px,1fr)_180px]"><label className="relative block"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Search categories" placeholder="Search categories" className="w-full rounded-lg border-slate-300 pl-9 text-sm focus:border-accent focus:ring-accent" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label><select aria-label="Filter categories by status" className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" value={active} onChange={(event) => { setActive(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></div>
      {isError ? <ErrorState message={error?.data?.message || 'Could not load categories.'} onRetry={refetch} /> : isLoading ? <LoadingState label="Loading categories…" /> : <>
        {mutationError && !editing && <p role="alert" className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{mutationError.data?.message || 'Category update failed.'}</p>}
        {editing && <div className="mb-5"><CategoryEditor key={editing.id || 'new'} category={editing.id ? editing : null} onCancel={() => setEditing(null)} onSave={save} isSaving={createState.isLoading || updateState.isLoading} error={mutationError?.data?.message} /></div>}
        {data?.items.length === 0 ? (editing ? null : <EmptyState title="No categories found" description={search ? 'Try another search term.' : isAdmin ? 'Add a category to start organizing products.' : 'The shop has not added any categories yet.'} />) : <>
          <div className="divide-y divide-slate-100">
            {data?.items.map((category) => <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"><div><div className="flex items-center gap-2"><h2 className="font-medium text-ink">{category.name}</h2><span className={`rounded-full px-2 py-0.5 text-xs ${category.active ? 'bg-teal-50 text-accent' : 'bg-slate-100 text-slate-500'}`}>{category.active ? 'Active' : 'Inactive'}</span></div><p className="mt-1 text-sm text-muted">{category.description || 'No description'}</p></div>{isAdmin && <div className="flex gap-2"><Button variant="secondary" className="min-h-9 px-3" onClick={() => setEditing(category)}>Edit</Button><Button variant="secondary" className="min-h-9 px-3" disabled={updateState.isLoading} onClick={() => toggleActive(category)}>{category.active ? 'Deactivate' : 'Activate'}</Button><Button variant="secondary" className="min-h-9 px-3 text-rose-700" disabled={deleteState.isLoading} onClick={() => remove(category)}><Trash2 size={15} /><span className="sr-only">Delete {category.name}</span></Button></div>}</div>)}
          </div>
          <div className="mt-4"><Pagination page={data.page} pages={data.pages} onChange={setPage} /></div>
        </>}
      </>}
    </Panel>
  </div>;
}
