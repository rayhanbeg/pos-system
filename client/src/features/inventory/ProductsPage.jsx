import { useState } from 'react';
import { Boxes, Plus, Search } from 'lucide-react';
import { useAdjustStockMutation, useCreateProductMutation, useGetCategoriesQuery, useGetProductsQuery, useGetSessionQuery, useStockInMutation, useUpdateProductMutation } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatMoney } from '../../utils/formatters.js';
import { ProductForm } from './ProductForm.jsx';
import { StockActionDialog } from './StockActionDialog.jsx';

export function ProductsPage({ lowStockOnly = false }) {
  const { data: session } = useGetSessionQuery();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [active, setActive] = useState('true');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [stockAction, setStockAction] = useState(null);
  const params = { q: search, page, limit: 20, ...(category && { category }), ...(active && { active }), ...(lowStockOnly && { lowStock: 'true' }) };
  const { data, isLoading, isError, error, refetch } = useGetProductsQuery(params);
  const categoriesQuery = useGetCategoriesQuery({ limit: 100 });
  const [createProduct, createState] = useCreateProductMutation();
  const [updateProduct, updateState] = useUpdateProductMutation();
  const [stockIn, stockInState] = useStockInMutation();
  const [adjustStock, adjustState] = useAdjustStockMutation();
  const isAdmin = session?.user?.role === 'admin';

  async function saveProduct(values) {
    try {
      if (editing?.id) await updateProduct({ id: editing.id, ...values }).unwrap();
      else await createProduct(values).unwrap();
      setEditing(null);
    } catch { /* The product form renders the mutation error. */ }
  }

  async function saveStock(values) {
    try {
      if (stockAction.mode === 'in') await stockIn({ id: stockAction.product.id, ...values }).unwrap();
      else await adjustStock({ id: stockAction.product.id, ...values }).unwrap();
      setStockAction(null);
    } catch { /* The stock dialog renders the mutation error. */ }
  }

  const stockError = stockInState.error || adjustState.error;
  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Inventory</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{lowStockOnly ? 'Low-stock alerts' : 'Products'}</h1><p className="mt-1 text-sm text-muted">{lowStockOnly ? 'Products at or below their configured stock limit.' : 'Search and manage the shop catalogue and stock.'}</p></div>{isAdmin && !lowStockOnly && <Button onClick={() => setEditing({})}><Plus size={16} />Add product</Button>}</div>
    <Panel>
      <div className="mb-4 grid gap-3 md:grid-cols-[minmax(220px,1fr)_200px_160px]"><label className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Search products" placeholder="Name, SKU, barcode or brand" className="w-full rounded-lg border-slate-300 pl-9 text-sm focus:border-accent focus:ring-accent" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label><select aria-label="Filter by category" className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="">All categories</option>{(categoriesQuery.data?.items || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{!lowStockOnly && <select aria-label="Filter by status" className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" value={active} onChange={(event) => { setActive(event.target.value); setPage(1); }}><option value="true">Active products</option><option value="false">Inactive products</option><option value="">All statuses</option></select>}</div>
      {categoriesQuery.isError && <p role="alert" className="mb-4 text-sm text-rose-700">Could not load category filters.</p>}
      {isError ? <ErrorState message={error?.data?.message || 'Could not load products.'} onRetry={refetch} /> : isLoading ? <LoadingState label="Loading products…" /> : data?.items.length === 0 ? <EmptyState title={lowStockOnly ? 'No low-stock products' : 'No products found'} description={lowStockOnly ? 'All products are above their low-stock limits.' : search ? 'Try changing your search or filters.' : isAdmin ? 'Add products to build the catalogue.' : 'The shop has not added any products yet.'} /> : <>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Product</th><th className="pb-3 pr-4 font-medium">SKU / Barcode</th><th className="pb-3 pr-4 font-medium">Category</th><th className="pb-3 pr-4 text-right font-medium">Stock</th>{isAdmin && <th className="pb-3 pr-4 text-right font-medium">Purchase</th>}<th className="pb-3 pr-4 text-right font-medium">Selling</th><th className="pb-3 font-medium">Status</th>{isAdmin && <th className="pb-3 font-medium">Actions</th>}</tr></thead><tbody className="divide-y divide-slate-100">
          {data.items.map((product) => <tr key={product.id} className="align-middle"><td className="py-3 pr-4"><div className="flex items-center gap-3">{product.imageUrl ? <img src={product.imageUrl} alt="" className="h-10 w-10 rounded-md border border-slate-200 object-cover" /> : <span className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-400"><Boxes size={18} /></span>}<div><p className="font-medium text-ink">{product.name}</p><p className="text-xs text-muted">{product.brand || product.unit}</p></div></div></td><td className="py-3 pr-4 text-slate-600"><div>{product.sku}</div><div className="text-xs text-muted">{product.barcode || '—'}</div></td><td className="py-3 pr-4 text-slate-600">{product.category?.name || '—'}</td><td className={`py-3 pr-4 text-right font-medium ${product.stock <= product.lowStockLimit ? 'text-amber-700' : 'text-slate-700'}`}>{product.stock} <span className="font-normal text-muted">{product.unit}</span></td>{isAdmin && <td className="py-3 pr-4 text-right text-slate-700">{formatMoney(product.purchasePricePaisa)}</td>}<td className="py-3 pr-4 text-right text-slate-700">{formatMoney(product.sellingPricePaisa)}</td><td className="py-3 pr-4"><span className={`rounded-full px-2 py-1 text-xs ${product.active ? 'bg-teal-50 text-accent' : 'bg-slate-100 text-slate-500'}`}>{product.active ? 'Active' : 'Inactive'}</span></td>{isAdmin && <td className="py-3"><div className="flex gap-2"><button className="text-xs font-semibold text-accent hover:underline" onClick={() => setEditing(product)}>Edit</button><button className="text-xs font-semibold text-accent hover:underline" onClick={() => setStockAction({ product, mode: 'in' })}>Stock in</button><button className="text-xs font-semibold text-accent hover:underline" onClick={() => setStockAction({ product, mode: 'adjust' })}>Adjust</button></div></td>}</tr>)}
        </tbody></table></div>
        <div className="mt-4 flex items-center justify-between text-sm text-muted"><span>{data.total} product{data.total === 1 ? '' : 's'}</span><Pagination page={data.page} pages={data.pages} onChange={setPage} /></div>
      </>}
    </Panel>
    {editing && <ProductForm categories={(categoriesQuery.data?.items || []).filter((item) => item.active)} product={editing.id ? editing : null} onCancel={() => setEditing(null)} onSave={saveProduct} isSaving={createState.isLoading || updateState.isLoading} saveError={(createState.error || updateState.error)?.data?.message} />}
    {stockAction && <StockActionDialog product={stockAction.product} mode={stockAction.mode} onClose={() => setStockAction(null)} onSave={saveStock} isSaving={stockInState.isLoading || adjustState.isLoading} error={stockError?.data?.message} />}
  </div>;
}
