import assert from 'node:assert/strict';
import test from 'node:test';
import { productResponse } from '../src/services/productSerializer.js';
import { serializeSale } from '../src/services/saleSerializer.js';

const product = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Tea',
  purchasePricePaisa: 6500,
  sellingPricePaisa: 9000,
  stock: 3,
  stockMovements: [{ reason: 'Supplier delivery' }],
  __v: 0,
};

test('cashier product response excludes purchase price and internal stock history', () => {
  const response = productResponse(product, 'cashier');
  assert.equal(response.id, product._id);
  assert.equal(response.sellingPricePaisa, 9000);
  assert.equal(Object.hasOwn(response, 'purchasePricePaisa'), false);
  assert.equal(Object.hasOwn(response, 'stockMovements'), false);
  assert.equal(Object.hasOwn(response, '__v'), false);
});

test('admin product response includes purchase price but keeps stock history internal', () => {
  const response = productResponse(product, 'admin');
  assert.equal(response.purchasePricePaisa, 6500);
  assert.equal(Object.hasOwn(response, 'stockMovements'), false);
});

test('cashier sale response omits the purchase-price snapshot', () => {
  const response = serializeSale({
    _id: 'sale-id', invoiceNumber: 'INV-2026-000001', idempotencyKey: 'secret-key', requestHash: 'secret-hash',
    items: [{ name: 'Tea', sellingPricePaisa: 9000, purchasePricePaisa: 6500 }],
  }, 'cashier');
  assert.equal(response.items[0].sellingPricePaisa, 9000);
  assert.equal(Object.hasOwn(response.items[0], 'purchasePricePaisa'), false);
  assert.equal(Object.hasOwn(response, 'idempotencyKey'), false);
  assert.equal(Object.hasOwn(response, 'requestHash'), false);
});
