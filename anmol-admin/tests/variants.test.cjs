const test = require('node:test');
const assert = require('node:assert/strict');
const { parseVariants } = require('../lib/variants.ts');

test('stock stays aligned with its size, including zero', () => {
  const row = { color: ' Red ', sizes: 'S, M, L', stockQtys: '3,0,8' };
  assert.deepEqual(parseVariants([row], 'STANDARD').variants.map(v => [v.size, v.stockQty]),
    [['S', 3], ['M', 0], ['L', 8]]);
  for (const stockQtys of ['3,,8', '3,8', '3,0,8,2', '3,a,8', '3,1.1,8', '3,-1,8']) {
    assert.ok(parseVariants([{ ...row, stockQtys }], 'STANDARD').error);
  }
  assert.ok(parseVariants([row, row], 'STANDARD').error);
  assert.ok(parseVariants([{ ...row, sizes: 'S,,L' }], 'STANDARD').error);
});

test('single-size products and sarees are handled separately', () => {
  const row = { color: 'Blue', sizes: '', stockQtys: '5' };
  assert.equal(parseVariants([row], 'STANDARD').variants[0].size, 'Free Size');
  assert.equal(parseVariants([row], 'SAREE').variants[0].size, undefined);
  assert.ok(parseVariants([{ ...row, stockQtys: '1,2' }], 'SAREE').error);
  assert.ok(parseVariants([{ ...row, color: ' ' }], 'SAREE').error);
});
