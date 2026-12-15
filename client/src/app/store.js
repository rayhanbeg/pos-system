import { configureStore } from '@reduxjs/toolkit';
import { api } from './services/api.js';
import { posReducer } from '../features/pos/posSlice.js';

export const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer, pos: posReducer },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
});

store.subscribe(() => {
  try { localStorage.setItem('counterpoint-pos', JSON.stringify(store.getState().pos)); }
  catch { /* POS still works if browser storage is unavailable. */ }
});
