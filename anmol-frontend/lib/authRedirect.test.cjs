const test = require('node:test');
const assert = require('node:assert/strict');
const { authRedirect } = require('./authRedirect.ts');

test('login resumes the original shopping flow', () => {
  for (const path of ['/checkout', '/membership', '/profile', '/product/blue?size=S#reviews']) {
    assert.equal(authRedirect('?redirect=' + encodeURIComponent(path)), path);
  }
});

test('unrelated or external destinations fall back to home', () => {
  for (const path of ['', '/login', '/api/chat', '//example.org', '/\\example.org', 'https://example.org', '/product/../api']) {
    assert.equal(authRedirect('?redirect=' + encodeURIComponent(path)), '/');
  }
});
