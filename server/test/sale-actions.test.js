import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';

test('returns, due collection and void preserve sales and reconcile stock and balances', { skip: !process.env.MONGODB_TEST_URI }, async () => {
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(process.env.MONGODB_TEST_URI);
  if (!/test/i.test(mongoose.connection.name)) {
    await mongoose.disconnect();
    throw new Error('MONGODB_TEST_URI must point to a dedicated test database');
  }
  const [{ Category }, { Customer }, { Product }, { Sale }, { Counter }, { ShopSettings }, { createSale }, actions] = await Promise.all([
    import('../src/models/Category.js'), import('../src/models/Customer.js'),
    import('../src/models/Product.js'), import('../src/models/Sale.js'),
    import('../src/models/Counter.js'), import('../src/models/ShopSettings.js'),
    import('../src/services/sales.js'), import('../src/services/saleActions.js'),
  ]);
  const suffix = randomUUID();
  const cashier = new mongoose.Types.ObjectId();
  const outsider = new mongoose.Types.ObjectId();
  const user = { _id: cashier, role: 'cashier' };
  let categoryId;
  let customerId;
  let productId;
  const saleKeys = [randomUUID(), randomUUID()];
  try {
    for (const model of [Category, Customer, Product, Sale, Counter, ShopSettings]) {
      const exists = await mongoose.connection.db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
      if (!exists) await model.createCollection();
      await model.createIndexes();
    }
    const category = await Category.create({ name: `Returns test ${suffix}` });
    categoryId = category._id;
    const customer = await Customer.create({ name: 'Returns test customer' });
    customerId = customer._id;
    const product = await Product.create({ name: 'Returns test item', sku: `RET-${suffix}`.slice(0, 64), category: categoryId, purchasePricePaisa: 400, sellingPricePaisa: 1000, stock: 8, lowStockLimit: 0 });
    productId = product._id;
    const makeSale = (idempotencyKey, quantity, amountPaisa) => createSale({ idempotencyKey, cashierId: cashier, cashierName: 'Test Cashier', body: {
      items: [{ productId: String(productId), quantity }], discountPaisa: 0, vatBasisPoints: 0,
      customerId: String(customerId), payments: [{ method: 'cash', amountPaisa, reference: '' }],
    } });

    const partial = await makeSale(saleKeys[0], 2, 800);
    assert.equal(partial.sale.duePaisa, 1200);
    await assert.rejects(actions.returnSale({ saleId: partial.sale.id, body: { items: [{ saleItemIndex: 0, quantity: 1 }], reason: 'Wrong cashier', refundMethod: 'cash' }, requestKey: randomUUID(), user: { _id: outsider, role: 'cashier' } }), { status: 404 });

    const returnKey = randomUUID();
    const firstReturnBody = { items: [{ saleItemIndex: 0, quantity: 1 }], reason: 'One unit returned', refundMethod: 'cash' };
    const firstReturn = await actions.returnSale({ saleId: partial.sale.id, body: firstReturnBody, requestKey: returnKey, user });
    assert.equal(firstReturn.sale.duePaisa, 200);
    assert.equal(firstReturn.sale.status, 'partially_returned');
    assert.equal((await Product.findById(productId)).stock, 7);
    const replay = await actions.returnSale({ saleId: partial.sale.id, body: firstReturnBody, requestKey: returnKey, user });
    assert.equal(replay.replayed, true);
    assert.equal((await Product.findById(productId)).stock, 7);

    const collection = await actions.collectSaleDue({ saleId: partial.sale.id, body: { amountPaisa: 200, method: 'bkash', reference: 'TEST' }, requestKey: randomUUID(), user });
    assert.equal(collection.sale.duePaisa, 0);
    const finalReturn = await actions.returnSale({ saleId: partial.sale.id, body: { items: [{ saleItemIndex: 0, quantity: 1 }], reason: 'Final unit returned', refundMethod: 'cash' }, requestKey: randomUUID(), user });
    assert.equal(finalReturn.sale.status, 'returned');
    assert.equal(finalReturn.sale.refundedPaisa, 1000);
    assert.equal(finalReturn.sale.paidPaisa, 0);
    assert.equal((await Product.findById(productId)).stock, 8);

    const forVoid = await makeSale(saleKeys[1], 1, 1000);
    const voided = await actions.voidSale({ saleId: forVoid.sale.id, body: { reason: 'Duplicate entry', refundMethod: 'cash' }, requestKey: randomUUID(), user: { _id: cashier, role: 'admin' } });
    assert.equal(voided.sale.status, 'voided');
    assert.equal(voided.sale.duePaisa, 0);
    assert.equal(voided.sale.refundedPaisa, 1000);
    assert.equal((await Product.findById(productId)).stock, 8);
    assert.equal(await Sale.countDocuments({ idempotencyKey: { $in: saleKeys } }), 2);
  } finally {
    await Sale.deleteMany({ idempotencyKey: { $in: saleKeys } });
    if (productId) await Product.findByIdAndDelete(productId);
    if (customerId) await Customer.findByIdAndDelete(customerId);
    if (categoryId) await Category.findByIdAndDelete(categoryId);
    await mongoose.disconnect();
  }
});
