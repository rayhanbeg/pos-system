import assert from 'node:assert/strict';
import test from 'node:test';
import { requireRole } from '../src/middleware/roles.js';

function invoke(role, allowed) {
  const req = role ? { user: { role } } : {};
  let statusCode = 200;
  let response;
  let nextCalled = false;
  const res = { status(code) { statusCode = code; return this; }, json(body) { response = body; return this; } };
  requireRole(...allowed)(req, res, () => { nextCalled = true; });
  return { statusCode, response, nextCalled };
}

test('admins and cashiers receive only their explicitly allowed API access', () => {
  assert.deepEqual(invoke('admin', ['admin']), { statusCode: 200, response: undefined, nextCalled: true });
  assert.deepEqual(invoke('cashier', ['admin', 'cashier']), { statusCode: 200, response: undefined, nextCalled: true });
  assert.equal(invoke('cashier', ['admin']).statusCode, 403);
  assert.equal(invoke(undefined, ['admin', 'cashier']).statusCode, 401);
});

