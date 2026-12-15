import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';

test('MongoDB reports reconcile a persisted sale and return against its snapshots', { skip: !process.env.MONGODB_TEST_URI }, async () => {
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(process.env.MONGODB_TEST_URI);
  if (!/test/i.test(mongoose.connection.name)) {
    await mongoose.disconnect();
    throw new Error('MONGODB_TEST_URI must point to a dedicated test database');
  }
  const [{ Category }, { Product }, { Sale }, { loadReport }] = await Promise.all([
    import('../src/models/Category.js'), import('../src/models/Product.js'),
    import('../src/models/Sale.js'), import('../src/services/reporting.js'),
  ]);
  const suffix = randomUUID();
  const performer = new mongoose.Types.ObjectId();
  let categoryId;
  let productId;
  const saleIds = [];
  try {
    for (const model of [Category, Product, Sale]) {
      const exists = await mongoose.connection.db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
      if (!exists) await model.createCollection();
      await model.createIndexes();
    }
    const category = await Category.create({ name: `Report test ${suffix}` });
    categoryId = category._id;
    const product = await Product.create({ name: 'Report test tea', sku: `RPT-${suffix}`.slice(0, 64), category: categoryId, purchasePricePaisa: 400, sellingPricePaisa: 1000, stock: 3, lowStockLimit: 1 });
    productId = product._id;
    const sale = await Sale.create({
      invoiceNumber: `RPT-${suffix}`, idempotencyKey: randomUUID(), requestHash: 'report-test', cashier: performer,
      items: [{ product: productId, name: product.name, sku: product.sku, categoryId, categoryName: category.name, quantity: 2, sellingPricePaisa: 1000, purchasePricePaisa: 400, lineTotalPaisa: 2000, netLineTotalPaisa: 1980, netRevenuePaisa: 1800, returnedQuantity: 1 }],
      subtotalPaisa: 2000, discountPaisa: 200, vatBasisPoints: 1000, vatPaisa: 180, totalPaisa: 1980,
      payments: [{ method: 'cash', amountPaisa: 1980, appliedPaisa: 1980 }], paidPaisa: 990, duePaisa: 0,
      status: 'partially_returned', createdAt: new Date('2026-01-02T05:00:00.000Z'),
      returns: [{ requestKey: randomUUID(), requestHash: 'return-test', performedBy: performer, reason: 'Test return', refundMethod: 'cash', valuePaisa: 990, refundPaisa: 990, dueReductionPaisa: 0, createdAt: new Date('2026-01-03T05:00:00.000Z'), items: [{ saleItemIndex: 0, product: productId, name: product.name, sku: product.sku, quantity: 1, valuePaisa: 990 }] }],
    });
    saleIds.push(sale._id);
    const voidedSale = await Sale.create({
      invoiceNumber: `RPT-VOID-${suffix}`, idempotencyKey: randomUUID(), requestHash: 'report-void-test', cashier: performer,
      items: [{ product: productId, name: product.name, sku: product.sku, categoryId, categoryName: category.name, quantity: 1, sellingPricePaisa: 1000, purchasePricePaisa: 400, lineTotalPaisa: 1000, netLineTotalPaisa: 990, netRevenuePaisa: 900, returnedQuantity: 1 }],
      subtotalPaisa: 1000, discountPaisa: 100, vatBasisPoints: 1000, vatPaisa: 90, totalPaisa: 990,
      payments: [{ method: 'cash', amountPaisa: 990, appliedPaisa: 990 }], paidPaisa: 0, duePaisa: 0, status: 'voided', createdAt: new Date('2026-01-02T06:00:00.000Z'),
      voidRecord: { requestKey: randomUUID(), requestHash: 'void-test', reason: 'Test void', refundMethod: 'cash', valuePaisa: 990, dueReductionPaisa: 0, refundPaisa: 990, voidedBy: performer, voidedAt: new Date('2026-01-03T06:00:00.000Z'), items: [{ saleItemIndex: 0, product: productId, name: product.name, sku: product.sku, quantity: 1, valuePaisa: 990 }] },
    });
    saleIds.push(voidedSale._id);
    const report = await loadReport({ from: new Date('2026-01-01T18:00:00.000Z'), to: new Date('2026-01-04T18:00:00.000Z') });
    assert.equal(report.summary.unitsSold, 1);
    assert.equal(report.summary.salesPaisa, 990);
    assert.equal(report.summary.revenuePaisa, 900);
    assert.equal(report.summary.costPaisa, 400);
    assert.equal(report.summary.profitPaisa, 500);
    assert.equal(report.products.find(({ id }) => id === String(productId)).profitPaisa, 500);
    assert.equal(report.payments.find(({ method }) => method === 'cash').amountPaisa, 990);
  } finally {
    if (saleIds.length) await Sale.deleteMany({ _id: { $in: saleIds } });
    if (productId) await Product.findByIdAndDelete(productId);
    if (categoryId) await Category.findByIdAndDelete(categoryId);
    await mongoose.disconnect();
  }
});
