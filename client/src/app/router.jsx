import { createBrowserRouter, Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { AuthGate } from '../features/auth/AuthGate.jsx';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';
import { CategoriesPage } from '../features/inventory/CategoriesPage.jsx';
import { MovementsPage } from '../features/inventory/MovementsPage.jsx';
import { ProductsPage } from '../features/inventory/ProductsPage.jsx';
import { POSPage } from '../features/pos/POSPage.jsx';
import { InvoicePage } from '../features/invoices/InvoicePage.jsx';
import { SalesPage } from '../features/sales/SalesPage.jsx';
import { SaleDetailPage } from '../features/sales/SaleDetailPage.jsx';
import { CustomersPage } from '../features/customers/CustomersPage.jsx';
import { CustomerDetailPage } from '../features/customers/CustomerDetailPage.jsx';
import { ReportsPage } from '../features/reports/ReportsPage.jsx';
import { SettingsPage } from '../features/settings/SettingsPage.jsx';
import { AccountPage } from '../features/auth/AccountPage.jsx';
import { SetupPage } from '../features/auth/SetupPage.jsx';
import { UserManagementPage } from '../features/auth/UserManagementPage.jsx';
import { useGetSetupStatusQuery, useGetSessionQuery } from './services/api.js';
import { ErrorState, LoadingState } from '../components/ui/StatusState.jsx';

function SetupGate() {
  const location = useLocation();
  const { data, isLoading, isError, refetch } = useGetSetupStatusQuery();
  if (isLoading) return <LoadingState label="Checking first-run setup..." />;
  if (isError) return <ErrorState message="Could not check account setup. Check that the server is running, then retry." onRetry={refetch} />;
  if (data.setupRequired) return location.pathname === '/setup' ? <Outlet /> : <Navigate to="/setup" replace />;
  if (location.pathname === '/setup') return <Navigate to="/login" replace />;
  return <Outlet />;
}

function NotFoundPage() {
  return <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
    <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
      <p className="text-sm font-semibold text-accent">404</p>
      <h1 className="mt-2 text-xl font-semibold text-ink">Page not found</h1>
      <p className="mt-2 text-sm text-muted">That page does not exist or may have moved.</p>
      <Link className="mt-5 inline-flex rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800" to="/">Go to the app</Link>
    </section>
  </main>;
}

function AdminRoute({ children }) {
  const { data } = useGetSessionQuery();
  return data?.user?.role === 'admin' ? children : <Navigate to="/" replace />;
}

export const router = createBrowserRouter([
  {
    element: <SetupGate />,
    children: [
      { path: 'setup', element: <SetupPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: '*', element: <NotFoundPage /> },
      { path: '/', element: <AuthGate><AppLayout /></AuthGate>, children: [
        { index: true, element: <DashboardPage /> },
        { path: 'account', element: <AccountPage /> },
        { path: 'users', element: <AdminRoute><UserManagementPage /></AdminRoute> },
        { path: 'pos', element: <POSPage /> },
        { path: 'invoices/:id', element: <InvoicePage /> },
        { path: 'sales', element: <SalesPage /> },
        { path: 'sales/:id', element: <SaleDetailPage /> },
        { path: 'customers', element: <CustomersPage /> },
        { path: 'customers/:id', element: <CustomerDetailPage /> },
        { path: 'settings', element: <AdminRoute><SettingsPage /></AdminRoute> },
        { path: 'reports', element: <AdminRoute><ReportsPage /></AdminRoute> },
        { path: 'categories', element: <CategoriesPage /> },
        { path: 'products', element: <ProductsPage /> },
        { path: 'low-stock', element: <ProductsPage lowStockOnly /> },
        { path: 'stock-movements', element: <AdminRoute><MovementsPage /></AdminRoute> },
      ] },
    ],
  },
]);
