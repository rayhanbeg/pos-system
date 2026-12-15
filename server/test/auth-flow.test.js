import assert from 'node:assert/strict';
import test from 'node:test';

test('first-run setup, temporary passwords, roles and account changes work end to end', { skip: !process.env.MONGODB_TEST_URI }, async () => {
  const mongoose = (await import('mongoose')).default;
  await mongoose.connect(process.env.MONGODB_TEST_URI);
  if (!/test/i.test(mongoose.connection.name)) {
    await mongoose.disconnect();
    throw new Error('MONGODB_TEST_URI must point to a dedicated test database');
  }
  const [{ User }, { Counter }, { app }] = await Promise.all([
    import('../src/models/User.js'), import('../src/models/Counter.js'), import('../src/app.js'),
  ]);
  const ensureCollection = async (model) => {
    const exists = await mongoose.connection.db.listCollections({ name: model.collection.name }, { nameOnly: true }).hasNext();
    if (!exists) await model.createCollection();
    await model.createIndexes();
  };
  await ensureCollection(User);
  await ensureCollection(Counter);
  await User.deleteMany({});
  await Counter.updateOne({ _id: 'user-admin-lock' }, { $set: { sequence: 0 } }, { upsert: true });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, { method = 'GET', body, cookie } = {}) => fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const strong = 'Initial-Admin-42!';
  try {
    assert.deepEqual(await (await request('/auth/setup-status')).json(), { setupRequired: true });
    const invalid = await request('/auth/setup', { method: 'POST', body: { name: 'Admin', email: 'admin@test.example', password: 'weak', confirmPassword: 'weak' } });
    assert.equal(invalid.status, 400);

    const racingSetups = await Promise.all([
      request('/auth/setup', { method: 'POST', body: { name: 'First Admin', email: 'first@test.example', password: strong, confirmPassword: strong } }),
      request('/auth/setup', { method: 'POST', body: { name: 'Second Admin', email: 'second@test.example', password: strong, confirmPassword: strong } }),
    ]);
    assert.deepEqual(racingSetups.map(({ status }) => status).sort(), [201, 409]);
    assert.deepEqual(await (await request('/auth/setup-status')).json(), { setupRequired: false });
    assert.equal(await User.countDocuments({ role: 'admin' }), 1);
    const storedAdmin = await User.findOne({ role: 'admin' }).select('+passwordHash');
    assert.notEqual(storedAdmin.passwordHash, strong);

    const adminLogin = await request('/auth/login', { method: 'POST', body: { email: 'first@test.example', password: strong } });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie').split(';')[0];
    const createdCashierResponse = await request('/auth/users', { method: 'POST', cookie: adminCookie, body: { name: 'Shop Cashier', email: 'cashier@test.example', role: 'cashier' } });
    assert.equal(createdCashierResponse.status, 201);
    const { user: cashier, temporaryPassword } = await createdCashierResponse.json();
    assert.ok(temporaryPassword);
    assert.equal(cashier.mustChangePassword, true);
    const cashierStored = await User.findById(cashier.id).select('+passwordHash');
    assert.notEqual(cashierStored.passwordHash, temporaryPassword);

    const cashierLogin = await request('/auth/login', { method: 'POST', body: { email: cashier.email, password: temporaryPassword } });
    assert.equal(cashierLogin.status, 200);
    const cashierCookie = cashierLogin.headers.get('set-cookie').split(';')[0];
    const forbiddenUsers = await request('/auth/users', { cookie: cashierCookie });
    assert.equal(forbiddenUsers.status, 403);
    const mustChange = await request('/products', { cookie: cashierCookie });
    assert.equal(mustChange.status, 403);

    const changedPassword = 'Changed-Cashier-73!';
    const change = await request('/auth/password', { method: 'POST', cookie: cashierCookie, body: { currentPassword: temporaryPassword, password: changedPassword, confirmPassword: changedPassword } });
    assert.equal(change.status, 204);
    assert.equal((await request('/auth/me', { cookie: cashierCookie })).status, 401);
    const cashierRelogin = await request('/auth/login', { method: 'POST', body: { email: cashier.email, password: changedPassword } });
    assert.equal(cashierRelogin.status, 200);
    const newCashierCookie = cashierRelogin.headers.get('set-cookie').split(';')[0];

    const reset = await request(`/auth/users/${cashier.id}/reset-password`, { method: 'POST', cookie: adminCookie });
    assert.equal(reset.status, 200);
    const resetData = await reset.json();
    assert.ok(resetData.temporaryPassword);
    assert.equal(resetData.user.mustChangePassword, true);
    assert.equal((await request('/auth/me', { cookie: newCashierCookie })).status, 401);
    const cashierReloginWithReset = await request('/auth/login', { method: 'POST', body: { email: cashier.email, password: resetData.temporaryPassword } });
    assert.equal(cashierReloginWithReset.status, 200);

    const secondAdminResponse = await request('/auth/users', { method: 'POST', cookie: adminCookie, body: { name: 'Backup Admin', email: 'backup@test.example', role: 'admin' } });
    assert.equal(secondAdminResponse.status, 201);
    const secondAdmin = (await secondAdminResponse.json()).user;
    assert.equal((await request(`/auth/users/${secondAdmin.id}`, { method: 'PATCH', cookie: adminCookie, body: { active: false } })).status, 200);
    const demoteLastAdmin = await request(`/auth/users/${storedAdmin.id}`, { method: 'PATCH', cookie: adminCookie, body: { role: 'cashier' } });
    assert.equal(demoteLastAdmin.status, 409);
    const users = await (await request('/auth/users', { cookie: adminCookie })).json();
    assert.ok(users.items.every((user) => !('passwordHash' in user) && !('tokenVersion' in user)));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await User.deleteMany({});
    await Counter.deleteOne({ _id: 'user-admin-lock' });
    await mongoose.disconnect();
  }
});
