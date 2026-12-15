import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDashboard, buildReport, reportCsv } from '../src/services/reporting.js';

const productId = '507f1f77bcf86cd799439011';
const categoryId = '507f1f77bcf86cd799439012';
const sale = {
  _id: 'sale-1', invoiceNumber: 'INV-TEST-1', createdAt: new Date('2026-01-02T05:00:00.000Z'), status: 'voided',
  totalPaisa: 1980, subtotalPaisa: 2000, discountPaisa: 200,
  items: [{ product: productId, name: 'Tea', sku: 'TEA-1', categoryId, categoryName: 'Drinks', quantity: 2, lineTotalPaisa: 2000, netLineTotalPaisa: 1980, netRevenuePaisa: 1800, purchasePricePaisa: 400 }],
  payments: [{ method: 'cash', amountPaisa: 1980, appliedPaisa: 1980 }], dueCollections: [],
  returns: [{ createdAt: new Date('2026-01-03T05:00:00.000Z'), items: [{ saleItemIndex: 0, product: productId, name: 'Tea', sku: 'TEA-1', quantity: 1, valuePaisa: 990 }], valuePaisa: 990, refundPaisa: 990, refundMethod: 'cash' }],
  voidRecord: { voidedAt: new Date('2026-01-04T05:00:00.000Z'), items: [{ saleItemIndex: 0, product: productId, name: 'Tea', sku: 'TEA-1', quantity: 1, valuePaisa: 990 }], valuePaisa: 990, refundPaisa: 990, refundMethod: 'cash' },
};
const products = [{ _id: productId, name: 'Tea', sku: 'TEA-1', category: { _id: categoryId, name: 'Drinks' }, stock: 3, purchasePricePaisa: 400, lowStockLimit: 1, active: true }];
const dueRecord = { _id: 'due-1', invoiceNumber: 'INV-DUE-1', customerName: 'A Customer', createdAt: new Date('2025-12-01T05:00:00.000Z'), duePaisa: 700, status: 'completed' };
const range = { from: new Date('2026-01-01T18:00:00.000Z'), to: new Date('2026-01-05T18:00:00.000Z') };

test('report totals reverse item revenue, cost, units, payment and sales for returns and voids', () => {
  const report = buildReport({ sales: [sale], products, dueRecords: [dueRecord], ...range });
  assert.deepEqual(report.summary, { orders: 0, unitsSold: 0, salesPaisa: 0, revenuePaisa: 0, costPaisa: 0, profitPaisa: 0 });
  assert.equal(report.products[0].unitsSold, 0);
  assert.equal(report.products[0].profitPaisa, 0);
  assert.equal(report.categories[0].profitPaisa, 0);
  assert.equal(report.payments.find(({ method }) => method === 'cash').amountPaisa, 0);
  assert.equal(report.dueTotalPaisa, 700);
  assert.equal(report.stockValuePaisa, 1200);
});

test('reports attribute partial return adjustments to their event day and exclude VAT from profit', () => {
  const partial = { ...sale, status: 'partially_returned', voidRecord: null, createdAt: new Date('2026-01-02T05:00:00.000Z') };
  const report = buildReport({ sales: [partial], products, dueRecords: [], from: range.from, to: new Date('2026-01-04T18:00:00.000Z') });
  assert.equal(report.summary.orders, 1);
  assert.equal(report.summary.unitsSold, 1);
  assert.equal(report.summary.salesPaisa, 990);
  assert.equal(report.summary.revenuePaisa, 900);
  assert.equal(report.summary.costPaisa, 400);
  assert.equal(report.summary.profitPaisa, 500);
  assert.equal(report.payments.find(({ method }) => method === 'cash').amountPaisa, 990);
  assert.equal(report.trend.find(({ date }) => date === '2026-01-03').salesPaisa, -990);
});

test('dashboard includes all seven Dhaka dates and current-day values', () => {
  const dashboardReport = buildReport({ sales: [sale], products, dueRecords: [], from: range.from, to: range.to });
  const weekStart = new Date('2025-12-31T18:00:00.000Z');
  const dashboard = buildDashboard(dashboardReport, '2026-01-04', weekStart);
  assert.equal(dashboard.trend.length, 4);
  assert.deepEqual(dashboard.today, { salesPaisa: -990, orders: 0, profitPaisa: -500, unitsSold: -1 });
  assert.equal(dashboard.topProducts.length, 0);
});

test('CSV quotes text and blocks spreadsheet formulas', () => {
  const report = buildReport({ sales: [], products: [{ ...products[0], name: '=HYPERLINK("x")' }], dueRecords: [] });
  const csv = reportCsv(report, 'products');
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
});

