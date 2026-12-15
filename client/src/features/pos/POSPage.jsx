import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Plus, ScanBarcode, ShoppingCart, Trash2, X } from 'lucide-react';
import {
  addPayment, addProduct, clearCart, holdCart, removeHeldCart, removePayment, removeProduct,
  resumeCart, setCustomer, setCustomerDetails, setDiscount, setPayment, setQuantity, setVatBasisPoints, setVatEnabled,
} from './posSlice.js';
import {
  useCreateSaleMutation, useGetCategoriesQuery,
  useGetCustomersQuery, useGetProductsQuery, useGetShopSettingsQuery, useLazyLookupProductQuery,
} from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';
import { calculateVatPaisa, lineTotalFromPaisa } from '../../utils/saleMath.js';

function takaInput(paisa) { return (paisa / 100).toFixed(2); }
function parseTaka(value) { return /^\d{0,8}(\.\d{0,2})?$/.test(value) ? Math.round(Number(value || 0) * 100) : null; }

function readPendingAttempt() {
  try { return JSON.parse(localStorage.getItem('counterpoint-pending-sale') || 'null'); }
  catch { return null; }
}

export function POSPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const cart = useSelector((state) => state.pos.cart);
  const heldCarts = useSelector((state) => state.pos.heldCarts);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategoryFilter] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [discountText, setDiscountText] = useState(takaInput(cart.discountPaisa));
  const [vatText, setVatText] = useState((cart.vatBasisPoints / 100).toString());
  const [scanError, setScanError] = useState('');
  const [saleError, setSaleError] = useState('');
  const pendingAttempt = useRef(readPendingAttempt());
  const [uncertain, setUncertain] = useState(Boolean(pendingAttempt.current));
  const searchRef = useRef(null);
  const discountRef = useRef(null);
  const checkoutRef = useRef(() => {});
  const holdRef = useRef(() => {});

  const productQuery = useGetProductsQuery({ q: debouncedSearch, ...(category && { category }), active: 'true', page: 1, limit: 30 });
  const categoriesQuery = useGetCategoriesQuery({ active: 'true', page: 1, limit: 100 });
  const customersQuery = useGetCustomersQuery({ q: customerSearch, limit: 100 });
  const [lookupProduct] = useLazyLookupProductQuery();
  const [createSale, saleState] = useCreateSaleMutation();
  const shopSettingsQuery = useGetShopSettingsQuery();
  const itemsById = useMemo(() => new Map(cart.items.map((item) => [item.productId, item])), [cart.items]);
  const subtotalPaisa = cart.items.reduce((sum, item) => sum + lineTotalFromPaisa(item.sellingPricePaisa, item.quantity), 0);
  const taxablePaisa = Math.max(0, subtotalPaisa - cart.discountPaisa);
  const vatPaisa = cart.vatEnabled ? calculateVatPaisa(taxablePaisa, cart.vatBasisPoints) : 0;
  const totalPaisa = taxablePaisa + vatPaisa;
  const paymentTotalPaisa = cart.payments.reduce((sum, payment) => sum + (payment.amountPaisa === null ? totalPaisa : payment.amountPaisa || 0), 0);
  const nonCashPaymentPaisa = cart.payments.filter((payment) => payment.method !== 'cash').reduce((sum, payment) => sum + (payment.amountPaisa === null ? totalPaisa : payment.amountPaisa || 0), 0);
  const duePaisa = Math.max(0, totalPaisa - paymentTotalPaisa);
  const changePaisa = Math.max(0, paymentTotalPaisa - totalPaisa);
  const paymentOverage = nonCashPaymentPaisa > totalPaisa;

  useEffect(() => { setDiscountText(takaInput(cart.discountPaisa)); }, [cart.discountPaisa]);
  useEffect(() => { setVatText((cart.vatBasisPoints / 100).toString()); }, [cart.vatBasisPoints]);
  useEffect(() => {
    const rate = shopSettingsQuery.data?.settings?.vatBasisPoints || 0;
    if (!cart.items.length && !cart.vatEnabled && cart.vatBasisPoints === 0 && rate > 0) {
      dispatch(setVatBasisPoints(rate));
      dispatch(setVatEnabled(true));
    }
  }, [cart.items.length, cart.vatBasisPoints, cart.vatEnabled, dispatch, shopSettingsQuery.data]);
  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(timeout);
  }, [search]);

  function addToCart(product) {
    const existing = itemsById.get(product.id);
    if (!product.active || product.stock <= (existing?.quantity || 0)) {
      setScanError(`No additional stock available for ${product.name}.`);
      return;
    }
    dispatch(addProduct(product));
    setScanError('');
  }

  async function handleSearchSubmit(event) {
    event.preventDefault();
    const barcode = search.trim();
    if (!barcode) return;
    try {
      const result = await lookupProduct(barcode).unwrap();
      addToCart(result.product);
      setSearch('');
      searchRef.current?.focus();
    } catch (error) {
      setScanError(error?.data?.message || 'Barcode lookup failed. Choose a product from the results.');
    }
  }

  const holdCurrentCart = useCallback(() => {
    if (cart.items.length && !uncertain) {
      dispatch(holdCart(''));
      setSaleError('');
    }
  }, [cart.items.length, dispatch, uncertain]);
  holdRef.current = holdCurrentCart;

  const payload = useMemo(() => ({
    items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
    discountPaisa: cart.discountPaisa,
    vatBasisPoints: cart.vatEnabled ? cart.vatBasisPoints : 0,
    customerId: cart.customerId || null,
    customerName: cart.customerName || '',
    customerPhone: cart.customerPhone || '',
    payments: cart.payments.map(({ method, amountPaisa, reference }) => ({ method, amountPaisa: amountPaisa === null ? null : amountPaisa || 0, reference })),
  }), [cart, totalPaisa]);

  async function submitSale() {
    if (uncertain && pendingAttempt.current) {
      await sendAttempt(pendingAttempt.current);
      return;
    }
    if (!cart.items.length || saleState.isLoading) return;
    if (cart.discountPaisa > subtotalPaisa) { setSaleError('Discount cannot exceed the cart subtotal.'); return; }
    if (paymentOverage) { setSaleError('Recorded payments cannot exceed the sale total.'); return; }
    if ((cart.customerPhone || '').trim() && !(cart.customerName || '').trim() && !cart.customerId) { setSaleError('Enter a customer name when providing a mobile number.'); return; }
    if (duePaisa > 0 && !cart.customerId && !(cart.customerName || '').trim()) { setSaleError('Enter a customer name before recording a balance due.'); return; }
    const attempt = { idempotencyKey: crypto.randomUUID(), payload };
    pendingAttempt.current = attempt;
    try { localStorage.setItem('counterpoint-pending-sale', JSON.stringify(attempt)); } catch { /* The in-memory idempotency key remains active. */ }
    await sendAttempt(attempt);
  }

  async function sendAttempt(attempt) {
    setSaleError('');
    try {
      const result = await createSale({ idempotencyKey: attempt.idempotencyKey, ...attempt.payload }).unwrap();
      try { localStorage.removeItem('counterpoint-pending-sale'); } catch { /* Ignore unavailable browser storage. */ }
      pendingAttempt.current = null;
      setUncertain(false);
      dispatch(clearCart());
      navigate(`/invoices/${result.sale.id}`);
    } catch (error) {
      const status = error?.status;
      const definitive = typeof status === 'number' && status < 500;
      setSaleError(error?.data?.message || 'The sale could not be confirmed. Retry confirmation before starting another sale.');
      if (definitive) {
        pendingAttempt.current = null;
        setUncertain(false);
        try { localStorage.removeItem('counterpoint-pending-sale'); } catch { /* Ignore unavailable browser storage. */ }
      } else {
        pendingAttempt.current = attempt;
        setUncertain(true);
      }
    }
  }
  checkoutRef.current = submitSale;

  useEffect(() => {
    function onShortcut(event) {
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')) return;
      if (event.key === 'F2') { event.preventDefault(); searchRef.current?.focus(); }
      else if (event.key === 'F4') { event.preventDefault(); discountRef.current?.focus(); }
      else if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); checkoutRef.current(); }
      else if (event.altKey && event.key.toLowerCase() === 'h') { event.preventDefault(); holdRef.current(); }
    }
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  const products = productQuery.data?.items || [];
  const customers = customersQuery.data?.items || [];
  const selectedCustomer = cart.customerId ? customers.find((customer) => customer.id === cart.customerId) || { id: cart.customerId, name: cart.customerName || '', phone: cart.customerPhone || '' } : null;
  const customerOptions = selectedCustomer && !customers.some((customer) => customer.id === selectedCustomer.id) ? [selectedCustomer, ...customers] : customers;
  const busy = saleState.isLoading || uncertain;

  return <div>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Counter sale</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Point of sale</h1><p className="mt-1 text-sm text-muted">Search or scan products, then review the cart and payment.</p></div><div className="text-xs text-muted">F2 Search · F4 Discount · Alt+H Hold · Ctrl+Enter Pay</div></div>
    {uncertain && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span>A checkout is awaiting confirmation. Retry the same request before continuing.</span><Button onClick={() => pendingAttempt.current && sendAttempt(pendingAttempt.current)} disabled={saleState.isLoading}>Retry confirmation</Button></div>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(360px,0.9fr)]">
      <Panel className="min-w-0">
        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(220px,1fr)_200px]">
          <form onSubmit={handleSearchSubmit} className="relative"><ScanBarcode size={17} className="absolute left-3 top-3 text-slate-400" /><input ref={searchRef} aria-label="Search or scan a barcode" placeholder="Search name, SKU or scan barcode + Enter" value={search} onChange={(event) => setSearch(event.target.value)} disabled={busy} className="w-full rounded-lg border-slate-300 pl-9 text-sm focus:border-accent focus:ring-accent" /><button type="submit" className="sr-only">Search or scan</button></form>
          <select aria-label="Filter products by category" value={category} onChange={(event) => setCategoryFilter(event.target.value)} disabled={busy} className="rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="">All categories</option>{(categoriesQuery.data?.items || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </div>
        {categoriesQuery.isError && <p role="alert" className="mb-3 text-sm text-rose-700">Could not load category filters.</p>}
        {scanError && <p role="status" className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{scanError}</p>}
        {productQuery.isError ? <ErrorState message={productQuery.error?.data?.message || 'Could not load products.'} onRetry={productQuery.refetch} /> : productQuery.isLoading ? <LoadingState label="Loading products…" /> : products.length === 0 ? <EmptyState title="No products found" description={search ? 'Try another search or scan a product barcode.' : 'Add active products to start a sale.'} /> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{products.map((product) => {
          const cartItem = itemsById.get(product.id);
          const unavailable = product.stock <= (cartItem?.quantity || 0);
          return <button key={product.id} type="button" disabled={busy || unavailable} onClick={() => addToCart(product)} className="rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-teal-300 hover:bg-teal-50/30 disabled:cursor-not-allowed disabled:opacity-50">
            <div className="flex items-start gap-3">{product.imageUrl ? <img src={product.imageUrl} alt="" className="h-12 w-12 rounded-md border border-slate-100 object-cover" /> : <span className="flex h-12 w-12 items-center justify-center rounded-md bg-slate-100 text-slate-400"><ShoppingCart size={18} /></span>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink">{product.name}</p><p className="truncate text-xs text-muted">{product.sku} · {product.category?.name || 'Uncategorised'}</p></div></div>
            <div className="mt-3 flex items-center justify-between"><span className="font-semibold text-accent">{formatMoney(product.sellingPricePaisa)}</span><span className={`text-xs ${unavailable ? 'text-rose-700' : 'text-muted'}`}>{unavailable ? 'Out of stock' : `${product.stock} ${product.unit}`}</span></div>
          </button>;
        })}</div>}
      </Panel>

      <aside className="space-y-4 xl:sticky xl:top-4">
        <Panel title={`Current sale${cart.items.length ? ` · ${cart.items.length} lines` : ''}`} className="max-h-[calc(100vh-2rem)] overflow-y-auto">
          {cart.items.length === 0 ? <EmptyState title="Cart is empty" description="Select a product or scan a barcode to begin." /> : <div className="space-y-3">{cart.items.map((item) => <div key={item.productId} className="border-b border-slate-100 pb-3 last:border-0"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{item.name}</p><p className="text-xs text-muted">{item.sku} · {formatMoney(item.sellingPricePaisa)} / {item.unit}</p></div><button aria-label={`Remove ${item.name}`} disabled={busy} onClick={() => dispatch(removeProduct(item.productId))} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><X size={16} /></button></div><div className="mt-2 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><button disabled={busy || item.quantity <= 1} onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity - 1 }))} className="h-8 w-8 rounded border border-slate-200 text-slate-600 disabled:opacity-40" aria-label="Decrease quantity">−</button><input type="number" min="0.001" max={item.stock} step="0.001" aria-label={`${item.name} quantity`} value={item.quantity} disabled={busy} onChange={(event) => { const quantity = Number(event.target.value); if (quantity > 0 && quantity <= item.stock) dispatch(setQuantity({ productId: item.productId, quantity })); }} className="w-16 rounded-md border-slate-300 px-2 py-1 text-center text-sm focus:border-accent focus:ring-accent" /><button disabled={busy || item.quantity >= item.stock} onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity + 1 }))} className="h-8 w-8 rounded border border-slate-200 text-slate-600 disabled:opacity-40" aria-label="Increase quantity">+</button></div><span className="text-sm font-semibold text-ink">{formatMoney(lineTotalFromPaisa(item.sellingPricePaisa, item.quantity))}</span></div></div>)}</div>}

          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-3"><label htmlFor="sale-discount" className="text-sm text-slate-600">Discount</label><div className="relative w-32"><span className="absolute left-3 top-2 text-sm text-muted">৳</span><input ref={discountRef} id="sale-discount" inputMode="decimal" value={discountText} disabled={busy} onChange={(event) => setDiscountText(event.target.value)} onBlur={() => { const value = parseTaka(discountText); if (value !== null) dispatch(setDiscount(value)); }} className="w-full rounded-lg border-slate-300 py-1.5 pl-7 pr-2 text-right text-sm focus:border-accent focus:ring-accent" /></div></div>
            <label className="flex items-center justify-between gap-3 text-sm text-slate-600"><span className="flex items-center gap-2"><input type="checkbox" checked={cart.vatEnabled} disabled={busy} onChange={(event) => dispatch(setVatEnabled(event.target.checked))} className="rounded border-slate-300 text-accent focus:ring-accent" />VAT</span><span className="flex items-center gap-2"><input aria-label="VAT rate percent" inputMode="decimal" value={vatText} disabled={busy || !cart.vatEnabled} onChange={(event) => setVatText(event.target.value)} onBlur={() => { if (/^\d{1,3}(\.\d{1,2})?$/.test(vatText)) dispatch(setVatBasisPoints(Math.round(Number(vatText) * 100))); }} className="w-20 rounded-lg border-slate-300 py-1.5 text-right text-sm focus:border-accent focus:ring-accent" />%</span></label>
            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm"><div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{formatMoney(subtotalPaisa)}</span></div><div className="flex justify-between text-slate-600"><span>Discount</span><span>−{formatMoney(cart.discountPaisa)}</span></div>{cart.vatEnabled && <div className="flex justify-between text-slate-600"><span>VAT ({(cart.vatBasisPoints / 100).toFixed(2)}%)</span><span>{formatMoney(vatPaisa)}</span></div>}<div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-ink"><span>Total</span><span>{formatMoney(totalPaisa)}</span></div></div>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold text-ink">Payments</h2><button disabled={busy} onClick={() => dispatch(addPayment())} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"><Plus size={14} />Split payment</button></div>
            <div className="space-y-2">{cart.payments.map((payment) => <div key={payment.id} className="grid grid-cols-[105px_1fr_32px] gap-2"><select aria-label="Payment method" disabled={busy} value={payment.method} onChange={(event) => dispatch(setPayment({ id: payment.id, field: 'method', value: event.target.value }))} className="rounded-lg border-slate-300 px-2 text-xs focus:border-accent focus:ring-accent"><option value="cash">Cash</option><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="card">Card</option></select><div className="relative"><span className="absolute left-2 top-2 text-xs text-muted">৳</span><input type="number" min="0" step="0.01" aria-label="Payment amount in taka" disabled={busy} value={takaInput(payment.amountPaisa === null ? totalPaisa : payment.amountPaisa)} onChange={(event) => { const value = parseTaka(event.target.value); if (value !== null) dispatch(setPayment({ id: payment.id, field: 'amountPaisa', value })); }} className="w-full rounded-lg border-slate-300 py-1.5 pl-6 pr-2 text-right text-sm focus:border-accent focus:ring-accent" /></div><button aria-label="Remove payment" disabled={busy || cart.payments.length < 2} onClick={() => dispatch(removePayment(payment.id))} className="rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30"><Trash2 size={15} /></button><input aria-label="Payment reference" disabled={busy} placeholder="Reference (optional)" value={payment.reference} onChange={(event) => dispatch(setPayment({ id: payment.id, field: 'reference', value: event.target.value }))} className="col-span-3 rounded-lg border-slate-300 px-2 py-1.5 text-xs focus:border-accent focus:ring-accent" /></div>)}</div>
            <div className="mt-3 flex justify-between text-sm"><span className="text-slate-600">Due</span><span className={`font-semibold ${duePaisa > 0 ? 'text-amber-700' : 'text-ink'}`}>{formatMoney(duePaisa)}</span></div>
            {changePaisa > 0 && <div className="mt-1 flex justify-between text-sm"><span className="text-slate-600">Change</span><span>{formatMoney(changePaisa)}</span></div>}
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
              <h3 className="text-sm font-semibold text-ink">Customer details <span className="font-normal text-muted">(optional)</span></h3>
              <label className="block text-xs font-medium text-slate-600">Select saved customer<select aria-label="Select saved customer" disabled={busy} value={cart.customerId || ''} onChange={(event) => { const selected = customerOptions.find((customer) => customer.id === event.target.value); dispatch(setCustomer(selected || null)); setCustomerSearch(''); }} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="">New customer or walk-in</option>{customerOptions.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` · ${customer.phone}` : ''}</option>)}</select></label>
              <input aria-label="Search customers" placeholder="Search saved customers by name or mobile" value={customerSearch} onChange={(event) => setCustomerSearch(event.target.value)} disabled={busy} className="w-full rounded-lg border-slate-300 text-xs focus:border-accent focus:ring-accent" />
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-slate-600">Customer name<input aria-label="Customer name for invoice" autoComplete="name" value={cart.customerName || ''} onChange={(event) => dispatch(setCustomerDetails({ field: 'name', value: event.target.value }))} disabled={busy} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" /></label>
                <label className="block text-xs font-medium text-slate-600">Mobile number<input aria-label="Customer mobile number for invoice" type="tel" autoComplete="tel" value={cart.customerPhone || ''} onChange={(event) => dispatch(setCustomerDetails({ field: 'phone', value: event.target.value }))} disabled={busy} className="mt-1 block w-full rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent" /></label>
              </div>
              <p className="text-xs text-muted">New customer details are saved to customer history with this sale. A customer name is required when the sale has a due balance.</p>
              {customersQuery.isError && <p role="alert" className="text-xs text-rose-700">Could not load saved customers. You can still enter customer details manually.</p>}
            </div>
          </div>
          {(saleError || paymentOverage || cart.discountPaisa > subtotalPaisa) && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{saleError || (paymentOverage ? 'Payments exceed the sale total.' : 'Discount cannot exceed the subtotal.')}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2"><Button type="button" variant="secondary" disabled={!cart.items.length || busy} onClick={holdCurrentCart}>Hold sale <span className="text-xs opacity-70">Alt+H</span></Button><Button id="checkout-button" type="button" disabled={!cart.items.length || busy || paymentOverage || cart.discountPaisa > subtotalPaisa} onClick={submitSale}>{saleState.isLoading ? 'Processing…' : `Complete · ${formatMoney(totalPaisa)}`}</Button></div>
        </Panel>

        <Panel title={`Held sales${heldCarts.length ? ` · ${heldCarts.length}` : ''}`}>
          {heldCarts.length === 0 ? <p className="text-sm text-muted">Held carts stay on this register until resumed or removed.</p> : <div className="space-y-2">{heldCarts.map((held) => <div key={held.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{held.label}</p><p className="text-xs text-muted">{held.cart.items.length} lines · {formatDhakaDate(held.heldAt, { dateStyle: 'short', timeStyle: 'short' })}</p></div><div className="flex gap-1"><button disabled={busy} onClick={() => dispatch(resumeCart(held.id))} className="text-xs font-semibold text-accent hover:underline">Resume</button><button aria-label={`Remove ${held.label}`} disabled={busy} onClick={() => dispatch(removeHeldCart(held.id))} className="rounded p-1 text-slate-400 hover:text-rose-700"><X size={15} /></button></div></div>)}</div>}
        </Panel>
      </aside>
    </div>
  </div>;
}
