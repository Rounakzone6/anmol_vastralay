const test = require('node:test');
const assert = require('node:assert/strict');
const { canRetryVerification, paymentProof } = require('./verification.ts');

const proof = {
  razorpay_order_id: 'order_one',
  razorpay_payment_id: 'pay_one',
  razorpay_signature: 'test-signature',
};

test('verification sends only the proof for the checkout order', () => {
  assert.deepEqual(paymentProof('order_one', { ...proof, isMember: true, amount: 1 }), proof);
  assert.equal(paymentProof('order_two', proof), null);
  assert.equal(paymentProof('order_one', null), null);
  assert.equal(paymentProof('order_one', { ...proof, razorpay_signature: '' }), null);
  assert.equal(paymentProof('order_one', { ...proof, razorpay_payment_id: 123 }), null);
});

test('verification can retry pending capture and temporary network or provider errors', () => {
  for (const code of ['CONFLICT', 'BAD_GATEWAY', 'TIMEOUT', undefined]) {
    assert.equal(canRetryVerification(code), true);
  }
  for (const code of ['BAD_REQUEST', 'FORBIDDEN', 'UNAUTHORIZED']) {
    assert.equal(canRetryVerification(code), false);
  }
});
