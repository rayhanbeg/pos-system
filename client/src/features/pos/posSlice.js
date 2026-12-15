import { createSlice, nanoid } from '@reduxjs/toolkit';

function newCart() {
  return { items: [], discountPaisa: 0, vatEnabled: false, vatBasisPoints: 0, customerId: '', customerName: '', customerPhone: '', payments: [{ id: nanoid(), method: 'cash', amountPaisa: null, reference: '' }] };
}

function initialPosState() {
  const empty = { cart: newCart(), heldCarts: [] };
  try {
    const saved = JSON.parse(localStorage.getItem('counterpoint-pos') || 'null');
    if (saved && Array.isArray(saved.cart?.items) && Array.isArray(saved.heldCarts)) return saved;
  } catch { /* Ignore unavailable or invalid browser storage. */ }
  return empty;
}

const posSlice = createSlice({
  name: 'pos',
  initialState: initialPosState,
  reducers: {
    addProduct(state, action) {
      const product = action.payload;
      const existing = state.cart.items.find((item) => item.productId === product.id);
      if (existing) existing.quantity = Number((existing.quantity + 1).toFixed(3));
      else state.cart.items.push({ productId: product.id, name: product.name, sku: product.sku, barcode: product.barcode || '', categoryName: product.category?.name || '', unit: product.unit, sellingPricePaisa: product.sellingPricePaisa, imageUrl: product.imageUrl || '', stock: product.stock, quantity: 1 });
    },
    setQuantity(state, action) {
      const { productId, quantity } = action.payload;
      const item = state.cart.items.find((entry) => entry.productId === productId);
      if (item) item.quantity = Math.round(Number(quantity) * 1000) / 1000;
    },
    removeProduct(state, action) { state.cart.items = state.cart.items.filter((item) => item.productId !== action.payload); },
    setDiscount(state, action) { state.cart.discountPaisa = Math.max(0, action.payload || 0); },
    setVatEnabled(state, action) { state.cart.vatEnabled = Boolean(action.payload); },
    setVatBasisPoints(state, action) { state.cart.vatBasisPoints = Math.min(10_000, Math.max(0, action.payload || 0)); },
    setCustomer(state, action) {
      const customer = action.payload;
      state.cart.customerId = customer?.id || '';
      state.cart.customerName = customer?.name || '';
      state.cart.customerPhone = customer?.phone || '';
    },
    setCustomerDetails(state, action) {
      const { field, value } = action.payload;
      if (field === 'name') state.cart.customerName = value;
      if (field === 'phone') state.cart.customerPhone = value;
    },
    setPayment(state, action) {
      const { id, field, value } = action.payload;
      const payment = state.cart.payments.find((entry) => entry.id === id);
      if (payment && ['method', 'amountPaisa', 'reference'].includes(field)) payment[field] = value;
    },
    addPayment(state) {
      if (state.cart.payments.length === 1 && state.cart.payments[0].amountPaisa === null) state.cart.payments[0].amountPaisa = 0;
      state.cart.payments.push({ id: nanoid(), method: 'cash', amountPaisa: 0, reference: '' });
    },
    removePayment(state, action) { if (state.cart.payments.length > 1) state.cart.payments = state.cart.payments.filter(({ id }) => id !== action.payload); },
    holdCart(state, action) {
      if (!state.cart.items.length) return;
      state.heldCarts.unshift({ id: nanoid(), label: action.payload?.trim() || `Held sale ${state.heldCarts.length + 1}`, heldAt: new Date().toISOString(), cart: state.cart });
      state.cart = newCart();
    },
    resumeCart(state, action) {
      const index = state.heldCarts.findIndex(({ id }) => id === action.payload);
      if (index < 0) return;
      if (state.cart.items.length) state.heldCarts.unshift({ id: nanoid(), label: `Held sale ${state.heldCarts.length + 1}`, heldAt: new Date().toISOString(), cart: state.cart });
      const [held] = state.heldCarts.splice(index + (state.cart.items.length ? 1 : 0), 1);
      state.cart = held.cart;
    },
    removeHeldCart(state, action) { state.heldCarts = state.heldCarts.filter(({ id }) => id !== action.payload); },
    clearCart(state) { state.cart = newCart(); },
  },
});

export const {
  addProduct, setQuantity, removeProduct, setDiscount, setVatEnabled, setVatBasisPoints, setCustomer, setCustomerDetails,
  setPayment, addPayment, removePayment, holdCart, resumeCart, removeHeldCart, clearCart,
} = posSlice.actions;
export const posReducer = posSlice.reducer;
