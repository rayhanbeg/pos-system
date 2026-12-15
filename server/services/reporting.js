import { allocatePaisa, lineTotalFromPaisa, proportionalAmount } from './saleMath.js';

const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'card'];
const DHAKA_TIME_ZONE = 'Asia/Dhaka';

function dateKey(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DHAKA_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value instanceof Date ? value : new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

function inRange(value, from, to) {
  const date = value ? new Date(value) : null;
  return Boolean(date && !Number.isNaN(date.getTime()) && (!from || date >= from) && (!to || date < to));
}

function add(map, key, values) {
  const current = map.get(key) || { unitsSold: 0, salesPaisa: 0, revenuePaisa: 0, costPaisa: 0, profitPaisa: 0 };
  current.unitsSold = Number((current.unitsSold + values.unitsSold).toFixed(3));
  current.salesPaisa += values.salesPaisa;
  current.revenuePaisa += values.revenuePaisa;
  current.costPaisa += values.costPaisa;
  current.profitPaisa += values.profitPaisa;
  map.set(key, current);
}

function lineRevenueSnapshots(sale) {
  const taxable = Math.max(0, sale.subtotalPaisa - sale.discountPaisa);
  return allocatePaisa(taxable, sale.items.map(({ lineTotalPaisa }) => lineTotalPaisa));
}

function saleItemRevenue(item, fallbackRevenue) {
  return Number.isSafeInteger(item.netRevenuePaisa) ? item.netRevenuePaisa : fallbackRevenue;
}

function eventMetrics(units, revenue, cost) {
  return { unitsSold: units, salesPaisa: 0, revenuePaisa: revenue, costPaisa: cost, profitPaisa: revenue - cost };
}

function addSaleEvents(sale, context) {
  const { from, to, productsById, productRows, categoryRows, paymentRows, trendRows, totals } = context;
  const items = sale.items || [];
  const fallbackRevenue = lineRevenueSnapshots(sale);
  const fallbackSales = allocatePaisa(sale.totalPaisa || 0, items.map(({ lineTotalPaisa }) => lineTotalPaisa));
  const categoryMeta = (item) => {
    const product = productsById.get(String(item.product));
    return {
      productId: String(item.product), productName: item.name,
      sku: item.sku, categoryId: item.categoryId ? String(item.categoryId) : product?.categoryId || 'uncategorized',
      categoryName: item.categoryName || product?.categoryName || 'Uncategorized',
    };
  };
  const addProductEvent = (item, itemIndex, units, revenue, cost, date, salesPaisa = 0) => {
    const meta = categoryMeta(item);
    const metric = eventMetrics(units, revenue, cost);
    metric.salesPaisa = salesPaisa;
    add(productRows, meta.productId, metric);
    add(categoryRows, meta.categoryId, metric);
    if (date) {
      const day = dateKey(date);
      const trend = trendRows.get(day) || { date: day, salesPaisa: 0, revenuePaisa: 0, profitPaisa: 0, unitsSold: 0, orders: 0 };
      trend.revenuePaisa += metric.revenuePaisa;
      trend.profitPaisa += metric.profitPaisa;
      trend.unitsSold = Number((trend.unitsSold + metric.unitsSold).toFixed(3));
      trendRows.set(day, trend);
    }
    totals.unitsSold = Number((totals.unitsSold + metric.unitsSold).toFixed(3));
    totals.revenuePaisa += metric.revenuePaisa;
    totals.costPaisa += metric.costPaisa;
    totals.profitPaisa += metric.profitPaisa;
  };
  const addSalesValue = (amount, date) => {
    totals.salesPaisa += amount;
    if (date) {
      const day = dateKey(date);
      const trend = trendRows.get(day) || { date: day, salesPaisa: 0, revenuePaisa: 0, profitPaisa: 0, unitsSold: 0, orders: 0 };
      trend.salesPaisa += amount;
      trendRows.set(day, trend);
    }
  };

  if (inRange(sale.createdAt, from, to)) {
    addSalesValue(sale.totalPaisa, sale.createdAt);
    const orderCount = sale.status === 'voided' ? 0 : 1;
    totals.orders += orderCount;
    const saleDay = dateKey(sale.createdAt);
    const saleTrend = trendRows.get(saleDay) || { date: saleDay, salesPaisa: 0, revenuePaisa: 0, profitPaisa: 0, unitsSold: 0, orders: 0 };
    saleTrend.orders += orderCount;
    trendRows.set(saleDay, saleTrend);
    items.forEach((item, index) => addProductEvent(item, index, item.quantity, saleItemRevenue(item, fallbackRevenue[index]), lineTotalFromPaisa(item.purchasePricePaisa || 0, item.quantity), sale.createdAt, item.netLineTotalPaisa ?? fallbackSales[index]));
    for (const payment of sale.payments || []) {
      const amount = payment.appliedPaisa ?? payment.amountPaisa ?? 0;
      paymentRows.set(payment.method, (paymentRows.get(payment.method) || 0) + amount);
    }
  }

  const returns = [...(sale.returns || [])].sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt));
  const returnedByItem = new Map();
  for (const record of returns) {
    const eventDate = record.createdAt;
    for (const returned of record.items || []) {
      const index = returned.saleItemIndex;
      const item = items[index];
      if (!item) continue;
      const previousQty = returnedByItem.get(index) || 0;
      const nextQty = Number((previousQty + returned.quantity).toFixed(3));
      returnedByItem.set(index, nextQty);
      if (inRange(eventDate, from, to)) {
        const itemRevenue = saleItemRevenue(item, fallbackRevenue[index]);
        const revenueReduction = proportionalAmount(itemRevenue, nextQty, item.quantity) - proportionalAmount(itemRevenue, previousQty, item.quantity);
        const totalCost = lineTotalFromPaisa(item.purchasePricePaisa || 0, item.quantity);
        const costReduction = proportionalAmount(totalCost, nextQty, item.quantity) - proportionalAmount(totalCost, previousQty, item.quantity);
        addProductEvent(item, index, -returned.quantity, -revenueReduction, -costReduction, eventDate, -returned.valuePaisa);
      }
    }
    if (inRange(eventDate, from, to)) {
      addSalesValue(-record.valuePaisa, eventDate);
      if (record.refundPaisa > 0) paymentRows.set(record.refundMethod, (paymentRows.get(record.refundMethod) || 0) - record.refundPaisa);
    }
  }

  const voidRecord = sale.voidRecord;
  if (voidRecord) {
    for (const voided of voidRecord.items || []) {
      const index = voided.saleItemIndex;
      const item = items[index];
      if (!item || !inRange(voidRecord.voidedAt, from, to)) continue;
      const itemRevenue = saleItemRevenue(item, fallbackRevenue[index]);
      const priorQuantity = returnedByItem.get(index) || 0;
      const priorRevenue = proportionalAmount(itemRevenue, priorQuantity, item.quantity);
      const totalCost = lineTotalFromPaisa(item.purchasePricePaisa || 0, item.quantity);
      const priorCost = proportionalAmount(totalCost, priorQuantity, item.quantity);
      addProductEvent(item, index, -voided.quantity, -(itemRevenue - priorRevenue), -(totalCost - priorCost), voidRecord.voidedAt, -voided.valuePaisa);
    }
    if (inRange(voidRecord.voidedAt, from, to)) {
      addSalesValue(-voidRecord.valuePaisa, voidRecord.voidedAt);
      if (voidRecord.refundPaisa > 0) paymentRows.set(voidRecord.refundMethod, (paymentRows.get(voidRecord.refundMethod) || 0) - voidRecord.refundPaisa);
    }
  }

  for (const collection of sale.dueCollections || []) {
    if (inRange(collection.createdAt, from, to)) paymentRows.set(collection.method, (paymentRows.get(collection.method) || 0) + collection.amountPaisa);
  }
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(headers, rows) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function buildReport({ sales, products, from, to, dueRecords = sales }) {
  const productsById = new Map(products.map((product) => [String(product._id), {
    categoryId: product.category?._id ? String(product.category._id) : product.categoryId ? String(product.categoryId) : 'uncategorized',
    categoryName: product.category?.name || product.categoryName || 'Uncategorized',
  }]));
  const productRows = new Map();
  const categoryRows = new Map();
  const paymentRows = new Map(PAYMENT_METHODS.map((method) => [method, 0]));
  const trendRows = new Map();
  const totals = { orders: 0, unitsSold: 0, salesPaisa: 0, revenuePaisa: 0, costPaisa: 0, profitPaisa: 0 };
  const context = { from, to, productsById, productRows, categoryRows, paymentRows, trendRows, totals };
  for (const sale of sales) addSaleEvents(sale, context);

  const productData = [...productRows].map(([id, metrics]) => {
    const source = sales.flatMap((sale) => sale.items || []).find((item) => String(item.product) === id);
    const product = products.find((item) => String(item._id) === id);
    const snapshot = source || {};
    const current = product || {};
    const categoryId = snapshot.categoryId ? String(snapshot.categoryId) : productsById.get(id)?.categoryId || 'uncategorized';
    const categoryName = snapshot.categoryName || productsById.get(id)?.categoryName || 'Uncategorized';
    return { id, name: snapshot.name || current.name || 'Unknown product', sku: snapshot.sku || current.sku || '', categoryId, categoryName, ...metrics };
  });
  const productTotals = new Map(productData.map((product) => [product.id, product]));
  const stockValuePaisa = products.reduce((sum, product) => sum + lineTotalFromPaisa(product.purchasePricePaisa || 0, product.stock || 0), 0);
  const stockItems = products.map((product) => ({
    id: String(product._id), name: product.name, sku: product.sku,
    categoryName: product.category?.name || 'Uncategorized', stock: product.stock || 0,
    purchasePricePaisa: product.purchasePricePaisa || 0,
    stockValuePaisa: lineTotalFromPaisa(product.purchasePricePaisa || 0, product.stock || 0),
    lowStockLimit: product.lowStockLimit || 0, active: product.active !== false,
  }));
  const productList = [...productTotals.values()];
  const activeProducts = products.filter((product) => product.active !== false);
  for (const product of activeProducts) {
    const id = String(product._id);
    if (!productTotals.has(id)) {
      const categoryId = product.category?._id ? String(product.category._id) : 'uncategorized';
      productList.push({ id, name: product.name, sku: product.sku, categoryId, categoryName: product.category?.name || 'Uncategorized', unitsSold: 0, salesPaisa: 0, revenuePaisa: 0, costPaisa: 0, profitPaisa: 0 });
    }
  }
  const byUnitsDesc = (left, right) => right.unitsSold - left.unitsSold || right.revenuePaisa - left.revenuePaisa || left.name.localeCompare(right.name);
  const byUnitsAsc = (left, right) => left.unitsSold - right.unitsSold || left.revenuePaisa - right.revenuePaisa || left.name.localeCompare(right.name);
  const categories = [...categoryRows].map(([id, metrics]) => {
    const match = productData.find(({ categoryId }) => categoryId === id);
    const current = products.find((product) => String(product.category?._id || product.categoryId) === id);
    return { id, name: match?.categoryName || current?.category?.name || 'Uncategorized', ...metrics };
  }).sort((left, right) => right.revenuePaisa - left.revenuePaisa);
  const payments = PAYMENT_METHODS.map((method) => ({ method, amountPaisa: paymentRows.get(method) || 0 }));
  const lowStock = products.filter((product) => product.active !== false && product.stock <= product.lowStockLimit)
    .map((product) => ({ id: String(product._id), name: product.name, sku: product.sku, stock: product.stock, lowStockLimit: product.lowStockLimit }));
  const dueSales = dueRecords.filter((sale) => sale.duePaisa > 0 && sale.status !== 'voided')
    .map((sale) => ({ id: String(sale._id), invoiceNumber: sale.invoiceNumber, customerName: sale.customerName || 'Unknown customer', customerPhone: sale.customerPhone || '', createdAt: sale.createdAt, duePaisa: sale.duePaisa }))
    .sort((left, right) => right.duePaisa - left.duePaisa);
  const dueTotalPaisa = dueSales.reduce((sum, sale) => sum + sale.duePaisa, 0);
  return {
    summary: { ...totals }, products: productList.sort(byUnitsDesc),
    bestSellers: [...productList].sort(byUnitsDesc).slice(0, 10),
    slowSellers: [...productList].sort(byUnitsAsc).slice(0, 10),
    categories, payments, stockValuePaisa, stockItems, lowStock, dueSales, dueTotalPaisa,
    trend: [...trendRows.values()].sort((left, right) => left.date.localeCompare(right.date)),
  };
}

export async function loadReport({ from, to }) {
  const [{ Product }, { Sale }] = await Promise.all([
    import('../models/Product.js'), import('../models/Sale.js'),
  ]);
  const saleFilter = {};
  if (from || to) {
    const createdAt = { ...(from && { $gte: from }), ...(to && { $lt: to }) };
    const eventMatch = (path) => ({ [path]: { ...(from && { $gte: from }), ...(to && { $lt: to }) } });
    saleFilter.$or = [
      { createdAt }, eventMatch('returns.createdAt'), eventMatch('dueCollections.createdAt'), eventMatch('voidRecord.voidedAt'),
    ];
  }
  const [sales, products, dueRecords] = await Promise.all([
    Sale.find(saleFilter).sort({ createdAt: 1 }).lean(),
    Product.find().populate('category', 'name').lean(),
    Sale.find({ duePaisa: { $gt: 0 }, status: { $ne: 'voided' } }).sort({ duePaisa: -1 }).lean(),
  ]);
  return buildReport({ sales, products, from, to, dueRecords });
}

export function reportCsv(report, dataset) {
  const taka = (paisa) => (paisa / 100).toFixed(2);
  if (dataset === 'products') return toCsv(
    ['Product', 'SKU', 'Category', 'Units sold', 'Sales incl VAT (BDT)', 'Revenue ex VAT (BDT)', 'Cost (BDT)', 'Profit (BDT)'],
    report.products.map((item) => [item.name, item.sku, item.categoryName, item.unitsSold, taka(item.salesPaisa), taka(item.revenuePaisa), taka(item.costPaisa), taka(item.profitPaisa)]),
  );
  if (dataset === 'categories') return toCsv(
    ['Category', 'Units sold', 'Sales incl VAT (BDT)', 'Revenue ex VAT (BDT)', 'Cost (BDT)', 'Profit (BDT)'],
    report.categories.map((item) => [item.name, item.unitsSold, taka(item.salesPaisa), taka(item.revenuePaisa), taka(item.costPaisa), taka(item.profitPaisa)]),
  );
  if (dataset === 'payments') return toCsv(['Payment method', 'Net collected (BDT)'], report.payments.map((item) => [item.method, taka(item.amountPaisa)]));
  if (dataset === 'stock') return toCsv(
    ['Product', 'SKU', 'Category', 'Active', 'On hand', 'Low-stock limit', 'Purchase price (BDT)', 'Stock value at cost (BDT)'],
    report.stockItems.map((item) => [item.name, item.sku, item.categoryName, item.active, item.stock, item.lowStockLimit, taka(item.purchasePricePaisa), taka(item.stockValuePaisa)]),
  );
  return toCsv(['Invoice', 'Customer', 'Phone', 'Date', 'Due (BDT)'], report.dueSales.map((item) => [item.invoiceNumber, item.customerName, item.customerPhone, item.createdAt?.toISOString?.() || item.createdAt, taka(item.duePaisa)]));
}

export function getTodayAndWeek(now = new Date()) {
  const today = dateKey(now);
  const [year, month, day] = today.split('-').map(Number);
  const todayStart = new Date(Date.UTC(year, month - 1, day, -6));
  const tomorrow = new Date(todayStart);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  return { today, todayStart, tomorrow, weekStart };
}

export function buildDashboard(report, today, weekStart) {
  const trend = new Map(report.trend.map((row) => [row.date, row]));
  const days = [];
  for (let date = new Date(weekStart); dateKey(date) <= today; date.setUTCDate(date.getUTCDate() + 1)) {
    const key = dateKey(date);
      days.push(trend.get(key) || { date: key, salesPaisa: 0, revenuePaisa: 0, profitPaisa: 0, unitsSold: 0, orders: 0 });
  }
  const todays = days[days.length - 1];
  return {
    today: { salesPaisa: todays.salesPaisa, orders: todays.orders, profitPaisa: todays.profitPaisa, unitsSold: todays.unitsSold },
    lowStockCount: report.lowStock.length,
    lowStock: report.lowStock.slice(0, 8),
    topProducts: report.bestSellers.filter((product) => product.unitsSold > 0).slice(0, 5),
    trend: days,
  };
}

