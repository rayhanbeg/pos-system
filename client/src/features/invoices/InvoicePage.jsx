import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { useGetSaleQuery, useGetShopSettingsQuery } from '../../app/services/api.js';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorState, LoadingState } from '../../components/ui/StatusState.jsx';
import { formatDhakaDate, formatMoney } from '../../utils/formatters.js';

export function InvoicePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const invoiceRef = useRef(null);
  const { currentData, isLoading, isFetching, isError, error, refetch } = useGetSaleQuery(id);
  const settingsQuery = useGetShopSettingsQuery();
  const [paper, setPaper] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const sale = currentData?.sale;
  const settings = settingsQuery.data?.settings;
  const layout = paper || settings?.defaultPaperSize || 'a4';
  const shop = useMemo(() => ({
    name: sale?.shopSnapshot?.name || settings?.name || '',
    logoUrl: sale?.shopSnapshot?.logoUrl || settings?.logoUrl || '',
    address: sale?.shopSnapshot?.address || settings?.address || '',
    phone: sale?.shopSnapshot?.phone || settings?.phone || '',
    footer: sale?.shopSnapshot?.footer || settings?.footer || '',
  }), [sale, settings]);

  useEffect(() => {
    setPaper('');
  }, [id]);

  useEffect(() => {
    if (!sale?.id) return;
    let active = true;
    setQrLoading(true);
    QRCode.toDataURL(`${window.location.origin}/invoices/${sale.id}`, { width: 144, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then((value) => { if (active) { setQrDataUrl(value); setQrError(''); setQrLoading(false); } })
      .catch(() => { if (active) { setQrError('Could not create the invoice QR code.'); setQrLoading(false); } });
    return () => { active = false; };
  }, [sale?.id]);

  async function downloadPdf() {
    if (!invoiceRef.current) return;
    setDownloadError('');
    setDownloading(true);
    try {
      const module = await import('html2pdf.js');
      const html2pdf = module.default;
      const height = Math.max(120, Math.ceil(invoiceRef.current.scrollHeight * 25.4 / 96 + 10));
      await html2pdf().set({
        margin: layout === 'a4' ? [10, 10, 10, 10] : [4, 4, 4, 4],
        filename: `${sale.invoiceNumber}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: layout === 'a4' ? 'a4' : [80, height], orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'] },
      }).from(invoiceRef.current).save();
    } catch {
      setDownloadError('Could not create the PDF. Use Print and choose Save as PDF.');
    } finally { setDownloading(false); }
  }

  if (isLoading || isFetching || settingsQuery.isLoading) return <LoadingState label="Loading invoice…" />;
  if (isError) return <ErrorState message={error?.data?.message || 'Could not load this invoice.'} onRetry={refetch} />;
  if (!sale) return <ErrorState message="Invoice not found." />;

  const changePaisa = sale.changePaisa || 0;
  const invoicePaidPaisa = sale.invoicePaidPaisa ?? sale.paidPaisa;
  const invoiceDuePaisa = sale.invoiceDuePaisa ?? sale.duePaisa;
  const invoiceChangePaisa = sale.invoiceChangePaisa ?? changePaisa;
  const cashierName = sale.cashierName || '—';
  return <div>
    <div className="invoice-toolbar no-print mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm font-medium text-accent">Completed sale</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Invoice {sale.invoiceNumber}</h1></div><div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor="invoice-layout">Invoice layout</label><select id="invoice-layout" aria-label="Invoice layout" value={layout} onChange={(event) => setPaper(event.target.value)} className="min-h-10 rounded-lg border-slate-300 text-sm focus:border-accent focus:ring-accent"><option value="thermal">80mm thermal</option><option value="a4">A4</option></select><Button variant="secondary" disabled={qrLoading || !qrDataUrl} onClick={() => window.print()}><Printer size={16} />Print</Button><Button variant="secondary" disabled={downloading || qrLoading || !qrDataUrl} onClick={downloadPdf}><Download size={16} />{downloading ? 'Preparing PDF…' : 'Download PDF'}</Button><Button onClick={() => navigate('/pos')}>New Sale</Button></div></div>
    {settingsQuery.isError && <p role="status" className="no-print mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Shop settings could not be loaded. This invoice uses the sale snapshot where available.</p>}
    {downloadError && <p role="alert" className="no-print mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{downloadError}</p>}
    <article ref={invoiceRef} className={`invoice-print invoice-${layout}`} data-paper={layout} aria-label={`${layout === 'a4' ? 'A4' : '80mm thermal'} invoice`}>
      <header className="invoice-header">
        {shop.logoUrl && <img src={shop.logoUrl} alt="Shop logo" className="invoice-logo" />}
        <div className="invoice-shop"><h2>{shop.name || 'Shop'}</h2>{shop.address && <p>{shop.address}</p>}{shop.phone && <p>{shop.phone}</p>}</div>
        <div className="invoice-title"><h1>INVOICE</h1><p>{sale.invoiceNumber}</p></div>
      </header>
      <section className="invoice-meta"><div><strong>Date</strong><span>{formatDhakaDate(sale.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</span></div><div><strong>Cashier</strong><span>{cashierName}</span></div><div><strong>Customer</strong><span>{sale.customerName || 'Walk-in customer'}</span>{sale.customerPhone && <span>{sale.customerPhone}</span>}</div></section>
      <table className="invoice-items"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>{sale.items.map((item, index) => <tr key={`${item.sku}-${index}`}><td><strong>{item.name}</strong><small>{item.sku}</small></td><td>{item.quantity} {item.unit || ''}</td><td>{formatMoney(item.sellingPricePaisa)}</td><td>{formatMoney(item.lineTotalPaisa)}</td></tr>)}</tbody></table>
      <section className="invoice-totals"><div><span>Subtotal</span><span>{formatMoney(sale.subtotalPaisa)}</span></div><div><span>Discount</span><span>−{formatMoney(sale.discountPaisa)}</span></div><div><span>VAT ({(sale.vatBasisPoints / 100).toFixed(2)}%)</span><span>{formatMoney(sale.vatPaisa)}</span></div><div className="invoice-grand-total"><strong>Total</strong><strong>{formatMoney(sale.totalPaisa)}</strong></div><div><span>Paid</span><span>{formatMoney(invoicePaidPaisa)}</span></div><div><span>Due</span><span>{formatMoney(invoiceDuePaisa)}</span></div><div><span>Change</span><span>{formatMoney(invoiceChangePaisa)}</span></div></section>
      {sale.payments?.length > 0 && <section className="invoice-payments"><h2>Payment details</h2>{sale.payments.map((payment, index) => <div key={`${payment.method}-${index}`}><span>{payment.method === 'bkash' ? 'bKash' : payment.method[0].toUpperCase() + payment.method.slice(1)}{payment.reference ? ` · ${payment.reference}` : ''}</span><span>{formatMoney(payment.amountPaisa)}</span></div>)}</section>}
      <footer className="invoice-footer">{shop.footer && <p>{shop.footer}</p>}{qrDataUrl && <img src={qrDataUrl} alt="QR code linking to this invoice" className="invoice-qr" />}<small>Invoice {sale.invoiceNumber}</small></footer>
      {qrError && <p className="invoice-qr-error">{qrError}</p>}
    </article>
  </div>;
}
