import assert from 'node:assert/strict';
import test from 'node:test';
import { allocatePaisa, calculateVatPaisa, lineTotalFromPaisa, proportionalAmount } from '../src/services/saleMath.js';
import { calculateVatPaisa as clientVat, lineTotalFromPaisa as clientLineTotal } from '../../client/src/utils/saleMath.js';

test('line and VAT calculations round integer paisa values', () => {
  assert.equal(lineTotalFromPaisa(101, 1.5), 152);
  assert.equal(calculateVatPaisa(10_001, 750), 750);
});

test('client cart totals use the same integer rounding as the server', () => {
  for (const quantity of [0.001, 0.005, 0.333, 1.5, 12.875]) {
    assert.equal(clientLineTotal(101, quantity), lineTotalFromPaisa(101, quantity));
  }
  assert.equal(clientVat(10_001, 750), calculateVatPaisa(10_001, 750));
});

test('discount and VAT allocations preserve the exact sale total', () => {
  const discounts = allocatePaisa(2, [1, 1, 1]);
  const vat = allocatePaisa(1, [1, 1, 1]);
  assert.deepEqual(discounts, [1, 1, 0]);
  assert.deepEqual(vat, [1, 0, 0]);
  assert.equal(discounts.reduce((sum, amount) => sum + amount, 0), 2);
  assert.equal(vat.reduce((sum, amount) => sum + amount, 0), 1);
});

test('sequential fractional returns allocate every paisa without duplication', () => {
  const first = proportionalAmount(1001, 0.333, 1);
  const second = proportionalAmount(1001, 0.666, 1) - first;
  const last = proportionalAmount(1001, 1, 1) - proportionalAmount(1001, 0.666, 1);
  assert.equal(first + second + last, 1001);
});
