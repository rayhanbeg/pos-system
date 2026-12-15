import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDhakaDate, formatMoney } from '../../client/src/utils/formatters.js';

test('money is formatted with the taka symbol from integer paisa', () => {
  assert.match(formatMoney(12345), /^৳/);
  assert.match(formatMoney(12345), /123\.45/);
});

test('date formatting uses Dhaka time', () => {
  const formatted = formatDhakaDate('2025-01-01T00:00:00Z', { dateStyle: 'short', timeStyle: 'short' });
  assert.match(formatted, /6:00/);
});
