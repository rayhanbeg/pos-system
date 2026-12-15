import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import { store } from './app/store.js';
import { router } from './app/router.jsx';
import './styles/index.css';
import './styles/print.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}><RouterProvider router={router} /></Provider>
  </React.StrictMode>,
);
