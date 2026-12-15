import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const stylesheet = await readFile(new URL('../../client/src/styles/print.css', import.meta.url), 'utf8');

test('invoice print stylesheet defines an 80mm thermal page', () => {
  assert.match(stylesheet, /@page\s+thermal\s*\{\s*size:\s*80mm\s+auto/i);
  assert.match(stylesheet, /\.invoice-thermal\s*\{\s*page:\s*thermal/i);
});

test('invoice print stylesheet defines A4 and keeps long rows together', () => {
  assert.match(stylesheet, /@page\s+a4invoice\s*\{\s*size:\s*A4\s+portrait/i);
  assert.match(stylesheet, /\.invoice-a4\s*\{\s*page:\s*a4invoice/i);
  assert.match(stylesheet, /\.invoice-items\s+tr\s*\{\s*break-inside:\s*avoid/i);
  assert.match(stylesheet, /\.invoice-items\s+thead\s*\{\s*display:\s*table-header-group/i);
});

test('print stylesheet suppresses other screens and retains only the invoice', () => {
  assert.match(stylesheet, /body\s+\*\s*\{\s*visibility:\s*hidden\s*!important/i);
  assert.match(stylesheet, /\.invoice-print,\s*\.invoice-print\s+\*/i);
});
