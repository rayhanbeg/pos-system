import { BarChart3, Boxes, CircleAlert, FolderTree, History, LayoutDashboard, LogOut, ReceiptText, ScanBarcode, Settings, Store, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useGetSessionQuery, useLogoutMutation } from '../../app/services/api.js';
import { Button } from '../ui/Button.jsx';

export function AppLayout() {
  const { data } = useGetSessionQuery();
  const [logout, { isLoading }] = useLogoutMutation();
  async function handleLogout() {
    try { await logout().unwrap(); } finally { window.location.assign('/login'); }
  }
  const user = data?.user;
  const links = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/pos', label: 'Counter sale', icon: ScanBarcode },
    { to: '/sales', label: 'Sales history', icon: ReceiptText },
    { to: '/customers', label: 'Customers', icon: Users },
    { to: '/products', label: 'Products', icon: Boxes },
    { to: '/categories', label: 'Categories', icon: FolderTree },
    { to: '/low-stock', label: 'Low-stock alerts', icon: CircleAlert },
    ...(user?.role === 'admin' ? [{ to: '/stock-movements', label: 'Stock movements', icon: History }] : []),
    ...(user?.role === 'admin' ? [{ to: '/reports', label: 'Reports', icon: BarChart3 }] : []),
    ...(user?.role === 'admin' ? [{ to: '/settings', label: 'Shop settings', icon: Settings }] : []),
    ...(user?.role === 'admin' ? [{ to: '/users', label: 'User management', icon: Users }] : []),
    { to: '/account', label: 'Profile and account', icon: Users },
  ];
  return <div className="min-h-screen bg-canvas md:flex">
    <aside className="flex w-full flex-col border-b border-slate-200 bg-white md:min-h-screen md:w-64 md:border-b-0 md:border-r">
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-accent"><Store size={19} /></span><div><p className="font-semibold text-ink">Counterpoint</p><p className="text-xs text-muted">Retail POS</p></div></div>
      <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 py-3 md:block md:space-y-1 md:py-4">{links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-teal-50 font-semibold text-accent' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'}`}><Icon size={17} /><span>{label}</span></NavLink>)}</nav>
      <div className="mt-auto hidden border-t border-slate-100 p-4 md:block"><div className="truncate text-sm font-medium text-ink">{user?.name}</div><div className="mt-0.5 text-xs capitalize text-muted">{user?.role}</div></div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-5 md:px-8"><div className="text-sm text-muted">Shop workspace</div><div className="flex items-center gap-3"><div className="hidden text-right sm:block"><p className="text-sm font-medium text-ink">{user?.name}</p><p className="text-xs capitalize text-muted">{user?.role}</p></div><Button variant="secondary" className="min-h-9 px-3" onClick={handleLogout} disabled={isLoading}><LogOut size={16} /><span className="hidden sm:inline">Sign out</span></Button></div></header>
      <main className="mx-auto w-full max-w-6xl p-5 md:p-8"><Outlet /></main>
    </div>
  </div>;
}
