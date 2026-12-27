// Run with node --test scripts/session-contract.cjs after installing both web apps.
// Execute the real Next route handlers with a local, stubbed tRPC upstream.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const fs = require('node:fs');

for (const app of ['anmol-admin', 'anmol-frontend']) {
  test(app + ' session boundary', async t => {
    const file = path.resolve(__dirname, '..', app, 'app/api/trpc/[procedure]/route.ts');
    const local = createRequire(file);
    const ts = local('typescript');
    const { NextRequest } = local('next/server');
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    });
    const routes = {};
    new Function('require', 'exports', outputText)(local, routes);
    const origin = 'https://store.example';
    const admin = app === 'anmol-admin';
    const cookie = admin ? 'anmol_staff' : 'anmol_shop';
    const role = admin ? 'STAFF' : 'CUSTOMER';
    let received;
    const upstream = t.mock.method(globalThis, 'fetch', async (_, init) => {
      received = init.headers.Authorization;
      return Response.json([{result: {data: {token:'session-value', user:{role}}}}]);
    });
    const call = (procedure, from = origin, method = 'POST') =>
      routes[method](new NextRequest(origin + '/api/trpc/' + procedure + '?batch=1', {
        method, headers: { origin: from, cookie: cookie + '=session-value' },
        body: method === 'POST' ? '{}' : undefined,
      }), {params: Promise.resolve({procedure})});
    assert.equal((await call('auth.verifyOtp', 'https://other.example')).status, 403);
    assert.equal(upstream.mock.callCount(), 0);
    const localPost = (from) => routes.POST(new NextRequest('http://localhost:3148/api/trpc/logout', {
      method: 'POST', headers: { host: '127.0.0.1:3148', origin: from },
    }), { params: Promise.resolve({procedure:'logout'}) });
    assert.equal((await localPost('http://127.0.0.1:3148')).status, 200);
    assert.equal((await localPost('http://127.0.0.1:3147')).status, 403);
    assert.equal((await localPost('http://localhost:3148')).status, 403);
    for (const procedure of admin ? ['auth.verifyOtp'] : ['auth.verifyOtp', 'auth.googleAuth']) {
      const response = await call(procedure);
      assert.equal(received, 'Bearer session-value');
      assert.deepEqual((await response.json())[0].result.data, { user: { role } });
      assert.equal(response.cookies.get(cookie).value, 'session-value');
      assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
      assert.match(response.headers.get('set-cookie'), /Secure/i);
    }
    assert.equal((await call('logout')).cookies.get(cookie).maxAge, 0);
    upstream.mock.mockImplementation(async () =>
      Response.json([{error:{data:{code:'UNAUTHORIZED', path:'auth.me'}}}], {status:401}));
    const guest = await routes.GET(new NextRequest(origin + '/api/trpc/auth.me?batch=1'),
      {params: Promise.resolve({procedure:'auth.me'})});
    assert.equal(guest.headers.has('set-cookie'), false);
    assert.equal((await call('auth.me', origin, 'GET')).cookies.get(cookie).maxAge, 0);
    if (admin) {
      upstream.mock.mockImplementation(async () =>
        Response.json([{result:{data:{token:'customer', user:{role:'CUSTOMER'}}}}]));
      assert.equal((await call('auth.verifyOtp')).cookies.has(cookie), false);
    }
  });
}
