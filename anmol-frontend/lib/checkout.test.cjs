const test = require('node:test');
const assert = require('node:assert/strict');
const { cartIssue } = require('./cartAvailability.ts');
const { checkoutTotals } = require('./checkout.ts');

const line = {
  product: { isActive: true },
  requiresVariant: true,
  variantId: 'blue',
  variant: { stockQty: 2 },
  quantity: 2,
};

test('checkout accepts the last available unit and products without variants', () => {
  assert.equal(cartIssue(line), null);
  assert.equal(cartIssue({ ...line, requiresVariant: false, variantId: null, variant: null }), null);
});

test('checkout blocks inactive products, deleted variants, and missing selections', () => {
  assert.ok(cartIssue({ ...line, product: { isActive: false } }));
  assert.ok(cartIssue({ ...line, requiresVariant: false, variant: null }));
  assert.ok(cartIssue({ ...line, variantId: null, variant: null }));
});

test('checkout distinguishes insufficient stock from sold-out items', () => {
  assert.match(cartIssue({ ...line, quantity: 3 }), /2 left/);
  assert.match(cartIssue({ ...line, variant: { stockQty: 0 } }), /Out of stock/);
});

test('discount ties round up in paise before delivery is added', () => {
  assert.deepEqual(checkoutTotals(107.90, 15, 20), {
    discountAmount: 16.19, finalTotal: 111.71, totalPaise: 11171,
  });
  assert.deepEqual(checkoutTotals(0.10 + 0.20, 0, 0), {
    discountAmount: 0, finalTotal: 0.30, totalPaise: 30,
  });
});
