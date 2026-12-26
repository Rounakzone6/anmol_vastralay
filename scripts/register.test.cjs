const test = require('node:test');
const assert = require('node:assert/strict');
const { billTotals, tenderError } = require('../anmol-admin/app/(admin)/pos/billing.ts');

test('tax follows discount and discounts cannot exceed the counter limit', () => {
  const items = [{ price: 1600, quantity: 2 }];
  assert.deepEqual(billTotals(items, 'FLAT', 200, 5), {
    subtotal: 3200, discountAmount: 200, taxAmount: 150, grandTotal: 3150,
    discountError: false, limit: 800,
  });
  assert.equal(billTotals(items, 'PERCENT', 25, 0).grandTotal, 2400);
  assert.equal(billTotals(items, 'PERCENT', 25.01, 0).discountError, true);
  for (const discount of [NaN, Infinity, -1, 1.001, 801])
    assert.equal(billTotals(items, 'FLAT', discount, 0).discountError, true);
});

test('cash and split payment checks accept exact paise and reject invalid amounts', () => {
  assert.equal(tenderError('SPLIT', 0.3, 0, 0.1, 0.2), '');
  assert.equal(tenderError('CASH', 100, 105, 0, 0), '');
  assert.ok(tenderError('CASH', 100, 99.99, 0, 0));
  assert.ok(tenderError('SPLIT', 100, 0, -5, 105));
  assert.ok(tenderError('SPLIT', 100, 0, 70, 29.99));
  assert.ok(tenderError('SPLIT', 100, 0, 70.001, 30));
});

