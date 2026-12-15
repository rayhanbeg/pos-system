import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';

test('two concurrent sales cannot both take the last unit', { skip: !process.env.MONGODB_TEST_URI }, async () => {
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(process.env.MONGODB_TEST_URI);
  if (!/test/i.test(mongoose.connection.name)) {
    await mongoose.disconnect();
    throw new Error('MONGODB_TEST_URI must point to a dedicated test database');
  }
  const [{ Category }, { Product }, { Sale }, { Counter }, { ShopSettings }, { createSale }] = await Promise.all([
    import('../src/models/Category.js'),
    import('../src/models/Product.js'),
    import('../src/models/Sale.js'),
    import('../src/models/Counter.js'),
    import('../src/models/ShopSettings.js'),
    import('../src/services/sales.js'),
  ]);
  const suffix = randomUUID();
  const keys = [randomUUID(), randomUUID()];
  let productId;
  let categoryId;
  try {
    for (const model of [Product, Sale, Counter, ShopSettings]) {
      const exists = await mongoose.connection.db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
      if (!exists) await model.createCollection();
      await model.createIndexes();
    }
    const category = await Category.create({ name: `Concurrency test ${suffix}` });
    categoryId = category._id;
    const product = await Product.create({
      name: 'Concurrency test item', sku: `TEST-${suffix}`.slice(0, 64), category: categoryId,
      purchasePricePaisa: 500, sellingPricePaisa: 1000, stock: 1, lowStockLimit: 0,
    });
    productId = product._id;
    const cashierId = new mongoose.Types.ObjectId();
    const request = (idempotencyKey) => createSale({
      idempotencyKey,
      cashierId,
      body: {
        items: [{ productId: String(productId), quantity: 1 }],
        discountPaisa: 0, vatBasisPoints: 0, customerId: null,
        payments: [{ method: 'cash', amountPaisa: 1000, reference: '' }],
      },
    });
    const results = await Promise.allSettled(keys.map(request));
    assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
    assert.equal(results.filter(({ status }) => status === 'rejected').length, 1);
    assert.equal((await Product.findById(productId)).stock, 0);
    assert.equal(await Sale.countDocuments({ idempotencyKey: { $in: keys } }), 1);
  } finally {
    await Sale.deleteMany({ idempotencyKey: { $in: keys } });
    if (productId) await Product.findByIdAndDelete(productId);
    if (categoryId) await Category.findByIdAndDelete(categoryId);
    await mongoose.disconnect();
  }
});
