import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../src/middleware/validate.js';

test('validated input removes control characters before handlers use it', () => {
  const schema = { safeParse: () => ({ success: true, data: { body: { name: 'Tea\u0000\u001f & Milk' }, params: {}, query: {} } }) };
  const req = { body: {}, params: {}, query: {} };
  let passed = false;
  validate(schema)(req, {}, () => { passed = true; });
  assert.equal(passed, true);
  assert.equal(req.validated.body.name, 'Tea & Milk');
});

