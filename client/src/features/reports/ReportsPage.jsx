import { useState } from 'react';
import { Download } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetReportsQuery } from '../../app/services/api.js';
import { Panel } from '../../components/ui/Panel.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';

function dhakaDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function dateOffset(value, days) {
  const date = new Date(`${value}T12:00:00+06:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return dhakaDate(date);
}

function presetRange(preset) {
  const today = dhakaDate();
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7days') return { from: dateOffset(today, -6), to: today };
  if (preset === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
  return null;
}

function csvHref(dataset, range) {
  const params = new URLSearchParams({ dataset, ...range });
  return `/api/reports/export?${params.toString()}`;
}

function DownloadCsv({ dataset, range, label }) {
  return <a href={csvHref(dataset, range)} download className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download size={15} />{label}</a>;
}

function ProductTable({ title, rows, emptyText, range }) {
  return <Panel title={title}>
    <div className="mb-3 flex justify-end"><DownloadCsv dataset="products" range={range} label="CSV" /></div>
    {!rows.length ? <EmptyState title="No product sales in this period" description={emptyText} /> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-3 font-medium">Product</th><th className="pb-3 pr-3 font-medium">Category</th><th className="pb-3 pr-3 text-right font-medium">Units</th><th className="pb-3 pr-3 text-right font-medium">Sales</th><th className="pb-3 pr-3 text-right font-medium">Revenue ex VAT</th><th className="pb-3 text-right font-medium">Profit</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map((item) => <tr key={item.id}><td className="py-3 pr-3"><p className="font-medium text-ink">{item.name}</p><p className="text-xs text-muted">{item.sku}</p></td><td className="py-3 pr-3 text-slate-600">{item.categoryName}</td><td className="py-3 pr-3 text-right text-slate-700">{item.unitsSold}</td><td className="py-3 pr-3 text-right text-slate-700">{formatMoney(item.salesPaisa)}</td><td className="py-3 pr-3 text-right text-slate-700">{formatMoney(item.revenuePaisa)}</td><td className="py-3 text-right font-medium text-ink">{formatMoney(item.profitPaisa)}</td></tr>)}</tbody></table></div>}
  </Panel>;
}

export function ReportsPage() {
  const [preset, setPreset] = useState('today');
  const [custom, setCustom] = useState(() => presetRange('today'));
  const range = preset === 'custom' ? custom : presetRange(preset);
  const { currentData, isLoading, isFetching, isError, error, refetch } = useGetReportsQuery(range);
  const report = currentData?.report;

  function choosePreset(value) {
    setPreset(value);
    if (value !== 'custom') setCustom(presetRange(value));
  }
  function setDate(key, value) {
    setPreset('custom');
    setCustom((current) => ({ ...current, [key]: value }));
  }

  return <div>
    <div className="mb-6"><p className="text-sm font-medium text-accent">Reports</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Sales and inventory</h1><p className="mt-1 text-sm text-muted">Returns and voids are recorded on the day they happen. Revenue excludes VAT; sales include VAT.</p></div>
    <Panel className="mb-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="text-xs font-medium text-slate-600">Period<select aria-label="Report period" value={preset} onChange={(event) => choosePreset(event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm"><option value="today">Today</option><option value="7days">Last 7 days</option><option value="month">This month</option><option value="custom">Custom range</option></select></label>
        <label className="text-xs font-medium text-slate-600">From<input type="date" value={range.from} onChange={(event) => setDate('from', event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm" /></label>
        <label className="text-xs font-medium text-slate-600">To<input type="date" value={range.to} onChange={(event) => setDate('to', event.target.value)} className="mt-1 block w-full rounded-lg border-slate-300 text-sm" /></label>
        <div className="flex items-end"><DownloadCsv dataset="products" range={range} label="Export products CSV" /></div>
      </div>
      {range.from > range.to && <p className="mt-3 text-sm text-rose-700">Start date must not be after end date.</p>}
    </Panel>

    {isError ? <Panel><ErrorState message={error?.data?.message || 'Could not load reports.'} onRetry={refetch} /></Panel> : isLoading || isFetching ? <Panel><LoadingState label="Loading report data..." /></Panel> : !report ? <Panel><EmptyState title="No report data" description="Choose a date range to load reports." /></Panel> : <>
      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Panel title="Sales incl VAT"><p className="text-2xl font-semibold text-ink">{formatMoney(report.summary.salesPaisa)}</p></Panel>
        <Panel title="Net revenue"><p className="text-2xl font-semibold text-ink">{formatMoney(report.summary.revenuePaisa)}</p></Panel>
        <Panel title="Gross profit"><p className={`text-2xl font-semibold ${report.summary.profitPaisa < 0 ? 'text-rose-700' : 'text-ink'}`}>{formatMoney(report.summary.profitPaisa)}</p></Panel>
        <Panel title="Units sold"><p className="text-2xl font-semibold text-ink">{report.summary.unitsSold}</p></Panel>
        <Panel title="Orders"><p className="text-2xl font-semibold text-ink">{report.summary.orders}</p></Panel>
      </div>
      <Panel className="mb-4" title="Stock value and outstanding dues" description="Stock value uses current on hand quantity at purchase cost. Outstanding dues are current balances.">
        <div className="grid gap-4 sm:grid-cols-2"><div><p className="text-xs text-muted">Stock value at cost</p><p className="mt-1 text-xl font-semibold text-ink">{formatMoney(report.stockValuePaisa)}</p><DownloadCsv dataset="stock" range={range} label="Export stock CSV" /></div><div><p className="text-xs text-muted">Outstanding customer due</p><p className="mt-1 text-xl font-semibold text-amber-700">{formatMoney(report.dueTotalPaisa)}</p><DownloadCsv dataset="dues" range={range} label="Export due CSV" /></div></div>
      </Panel>
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <ProductTable title="Best sellers" rows={report.bestSellers.filter((item) => item.unitsSold > 0)} emptyText="No units were sold in this period." range={range} />
        <ProductTable title="Slow sellers" rows={report.slowSellers} emptyText="There are no active products." range={range} />
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Sales by category"><div className="mb-3 flex justify-end"><DownloadCsv dataset="categories" range={range} label="CSV" /></div>{report.categories.length === 0 ? <EmptyState title="No category sales" description="Sales by category will appear for this period." /> : <div className="space-y-3">{report.categories.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-sm"><span className="font-medium text-ink">{item.name}<span className="ml-2 font-normal text-muted">{item.unitsSold} units</span></span><span className="text-right"><span className="block font-medium">{formatMoney(item.revenuePaisa)} revenue</span><span className="text-xs text-muted">{formatMoney(item.profitPaisa)} profit</span></span></div>)}</div>}</Panel>
        <Panel title="Net collected by payment method"><div className="mb-3 flex justify-end"><DownloadCsv dataset="payments" range={range} label="CSV" /></div><div className="space-y-3">{report.payments.map((item) => <div key={item.method} className="flex justify-between border-b border-slate-100 pb-3 text-sm"><span className="capitalize text-slate-600">{item.method === 'bkash' ? 'bKash' : item.method}</span><span className="font-medium text-ink">{formatMoney(item.amountPaisa)}</span></div>)}</div></Panel>
      </div>
      <Panel title={`Outstanding due list (${report.dueSales.length})`} description="Only current balances are listed; returned and voided balances are already adjusted.">
        <div className="mb-3 flex justify-end"><DownloadCsv dataset="dues" range={range} label="CSV" /></div>
        {!report.dueSales.length ? <EmptyState title="No outstanding balances" description="Customer due balances will appear here." /> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><th className="pb-3 pr-4 font-medium">Invoice</th><th className="pb-3 pr-4 font-medium">Customer</th><th className="pb-3 pr-4 font-medium">Date</th><th className="pb-3 text-right font-medium">Due</th></tr></thead><tbody className="divide-y divide-slate-100">{report.dueSales.map((item) => <tr key={item.id}><td className="py-3 pr-4"><Link to={`/sales/${item.id}`} className="font-semibold text-accent hover:underline">{item.invoiceNumber}</Link></td><td className="py-3 pr-4 text-slate-600">{item.customerName}{item.customerPhone && <small className="block text-xs text-muted">{item.customerPhone}</small>}</td><td className="py-3 pr-4 text-slate-600">{formatDhakaDate(item.createdAt, { dateStyle: 'medium' })}</td><td className="py-3 text-right font-semibold text-amber-700">{formatMoney(item.duePaisa)}</td></tr>)}</tbody></table></div>}
      </Panel>
    </>}
  </div>;
}

