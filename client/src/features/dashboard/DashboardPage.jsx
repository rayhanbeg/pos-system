import { ArrowUpRight, BarChart3, Boxes, CircleAlert, ReceiptText, ScanBarcode, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetDashboardQuery, useGetSessionQuery } from '../../app/services/api.js';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';

function CashierDashboard() {
  return <div>
    <div className="mb-7"><p className="text-sm font-medium text-accent">Overview</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Your shop workspace</h1><p className="mt-2 text-sm text-muted">Manage counter sales, customers and stock.</p></div>
    <div className="grid gap-4 sm:grid-cols-2"><Panel title="Counter sale" description="Scan products, record payments and hold carts for later."><div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4"><ScanBarcode className="text-accent" size={20} /><Link to="/pos" className="text-sm font-medium text-accent hover:underline">Open point of sale</Link></div></Panel><Panel title="Sales history" description="Review your sales and reprint invoices."><div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4"><ReceiptText className="text-accent" size={20} /><Link to="/sales" className="text-sm font-medium text-accent hover:underline">View your sales</Link></div></Panel><Panel title="Customers" description="Review customer balances and collect due payments."><div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4"><Users className="text-accent" size={20} /><Link to="/customers" className="text-sm font-medium text-accent hover:underline">Open customers</Link></div></Panel><Panel title="Low-stock alerts" description="Find products at or below their configured stock limit."><div className="flex items-center gap-3 rounded-lg bg-slate-50 p-4"><CircleAlert className="text-accent" size={20} /><Link to="/low-stock" className="text-sm font-medium text-accent hover:underline">Review low stock</Link></div></Panel></div>
  </div>;
}

function TrendChart({ rows }) {
  const values = rows.map(({ salesPaisa }) => salesPaisa);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const points = rows.map((row, index) => {
    const x = rows.length < 2 ? 50 : 36 + index * (528 / (rows.length - 1));
    const y = 178 - ((row.salesPaisa - min) / span) * 144;
    return `${x},${y}`;
  }).join(' ');
  return <div>
    <div className="overflow-hidden"><svg role="img" aria-label="Daily sales trend for the last seven days" viewBox="0 0 600 220" className="h-56 w-full" preserveAspectRatio="none"><line x1="36" y1="178" x2="564" y2="178" stroke="#cbd5e1" strokeWidth="1" /><line x1="36" y1="106" x2="564" y2="106" stroke="#e2e8f0" strokeWidth="1" /><line x1="36" y1="34" x2="564" y2="34" stroke="#e2e8f0" strokeWidth="1" /><polyline fill="none" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={points} />{rows.map((row, index) => { const x = rows.length < 2 ? 300 : 36 + index * (528 / (rows.length - 1)); const y = 178 - ((row.salesPaisa - min) / span) * 144; return <g key={row.date}><circle cx={x} cy={y} r="4" fill="#0f766e" /><text x={x} y="205" textAnchor="middle" fill="#64748b" fontSize="11">{row.date.slice(5)}</text></g>; })}</svg></div>
    <p className="text-xs text-muted">Daily sales incl VAT, net of returns and voids recorded that day.</p>
  </div>;
}

function AdminDashboard() {
  const { data, isLoading, isError, error, refetch } = useGetDashboardQuery();
  const dashboard = data?.dashboard;
  if (isLoading) return <LoadingState label="Loading dashboard..." />;
  if (isError) return <ErrorState message={error?.data?.message || 'Could not load dashboard.'} onRetry={refetch} />;
  if (!dashboard) return <EmptyState title="No dashboard data" description="Dashboard totals will appear when sales are recorded." />;

  return <div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Overview</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Shop dashboard</h1><p className="mt-1 text-sm text-muted">Today, {formatDhakaDate(new Date(), { dateStyle: 'long' })}</p></div><Link to="/reports" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-teal-800"><BarChart3 size={16} />View reports</Link></div>
    <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Panel title="Today's sales"><p className="text-2xl font-semibold text-ink">{formatMoney(dashboard.today.salesPaisa)}</p><p className="mt-1 text-xs text-muted">Net of returns and voids</p></Panel><Panel title="Today's orders"><p className="text-2xl font-semibold text-ink">{dashboard.today.orders}</p></Panel><Panel title="Today's profit"><p className={`text-2xl font-semibold ${dashboard.today.profitPaisa < 0 ? 'text-rose-700' : 'text-ink'}`}>{formatMoney(dashboard.today.profitPaisa)}</p><p className="mt-1 text-xs text-muted">Revenue excluding VAT less product cost</p></Panel><Panel title="Low-stock products"><p className="text-2xl font-semibold text-amber-700">{dashboard.lowStockCount}</p><Link to="/low-stock" className="mt-1 inline-block text-xs font-medium text-accent hover:underline">Review alerts</Link></Panel></div>
    <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]"><Panel title="Sales trend" description="Last 7 days, using Dhaka dates"><TrendChart rows={dashboard.trend} /></Panel><Panel title="Top products" description="Ranked by net units sold in the last 7 days">{dashboard.topProducts.length === 0 ? <EmptyState title="No products sold" description="Top products will appear after sales are recorded." /> : <div className="divide-y divide-slate-100">{dashboard.topProducts.map((product, index) => <div key={product.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-accent">{index + 1}</span><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{product.name}</p><p className="text-xs text-muted">{product.sku}</p></div></div><span className="shrink-0 text-sm font-semibold text-slate-700">{product.unitsSold} sold</span></div>)}</div>}</Panel></div>
    <div className="grid gap-4 xl:grid-cols-2"><Panel title="Low-stock alerts"><div className="mb-2 flex justify-end"><Link to="/low-stock" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">All low stock <ArrowUpRight size={14} /></Link></div>{dashboard.lowStock.length === 0 ? <EmptyState title="Stock levels look good" description="No active product is at or below its low-stock limit." /> : <div className="divide-y divide-slate-100">{dashboard.lowStock.map((product) => <div key={product.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-medium text-ink">{product.name}</p><p className="text-xs text-muted">{product.sku}</p></div><p className="shrink-0 text-sm font-semibold text-amber-700">{product.stock} / {product.lowStockLimit} limit</p></div>)}</div>}</Panel><Panel title="Quick links"><div className="grid gap-3 sm:grid-cols-2"><Link to="/pos" className="flex items-center gap-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-accent hover:bg-teal-50"><ScanBarcode size={18} />Counter sale</Link><Link to="/products" className="flex items-center gap-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-accent hover:bg-teal-50"><Boxes size={18} />Product catalogue</Link><Link to="/reports" className="flex items-center gap-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-accent hover:bg-teal-50"><BarChart3 size={18} />Reports and exports</Link><Link to="/customers" className="flex items-center gap-3 rounded-lg bg-slate-50 p-4 text-sm font-medium text-accent hover:bg-teal-50"><Users size={18} />Customer balances</Link></div></Panel></div>
  </div>;
}

export function DashboardPage() {
  const { data } = useGetSessionQuery();
  return data?.user?.role === 'admin' ? <AdminDashboard /> : <CashierDashboard />;
}

