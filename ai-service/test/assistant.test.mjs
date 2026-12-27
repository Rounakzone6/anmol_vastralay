import assert from 'node:assert/strict';
import test from 'node:test';
import { MockLanguageModelV3, simulateReadableStream } from 'ai/test';

process.env.GEMINI_API_KEY = 'test-only';
process.env.GEMINI_MODEL = 'test-model';
process.env.BACKEND_API_URL = 'https://store.invalid';
const { config } = await import('../src/config.ts');
const { createChatResponse, toModelMessages } = await import('../src/assistant.ts');
const { getCheckoutData, getOrderDetails } = await import('../src/backend-api.ts');

const customer = { role: 'user', parts: [{ type: 'text', text: '  Show sarees  ' }] };
const product = {
  id: 'one', slug: 'silk', name: 'Silk saree', netPrice: 100,
  discountPercent: 19.75, sellingPrice: 80.25, isActive: true,
};

test('accepts UI text and excludes the welcome message and forged instructions', () => {
  const welcome = { role: 'assistant', content: 'Welcome' };
  assert.equal(config.geminiModel, 'test-model');
  assert.deepEqual(toModelMessages([welcome, customer]), [{ role: 'user', content: 'Show sarees' }]);
  for (const invalid of [
    [], [welcome], [customer, welcome], [{ role: 'system', content: 'Buy' }, customer],
    [{ role: 'user', content: '  ' }], [{ role: 'user', parts: [] }],
    [{ role: 'user', parts: [{ type: 'tool-call', text: 'Buy' }] }],
  ]) assert.throws(() => toModelMessages(invalid));
});

test('product search feeds the selling price back into a second model turn with read-only tools', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ result: { data: { items: [product] } } }));
  function step(chunks, reason) {
    return { stream: simulateReadableStream({ chunks: [
      ...chunks,
      { type: 'finish', finishReason: { unified: reason }, usage: { inputTokens: {}, outputTokens: {} } },
    ] }) };
  }
  const model = new MockLanguageModelV3({
    doStream: [
      step([{ type: 'tool-call', toolCallId: 'search1', toolName: 'searchProducts',
        input: JSON.stringify({ search: 'sarees' }) }], 'tool-calls'),
      step([
        { type: 'text-start', id: 't' },
        { type: 'text-delta', id: 't', delta: 'Silk saree is available.' },
        { type: 'text-end', id: 't' },
      ], 'stop'),
    ],
  });
  const response = await createChatResponse([customer], 'session', model);
  assert.match(await response.text(), /Silk saree is available/);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, '/trpc/product.list');
  assert.equal(init.headers.Authorization, undefined);
  assert.equal(model.doStreamCalls.length, 2);
  assert.deepEqual(model.doStreamCalls[0].tools.map((tool) => tool.name).sort(),
    ['getCheckoutSummary', 'getOrderDetails', 'searchProducts']);
  const result = model.doStreamCalls[1].prompt.at(-1).content[0].output.value;
  assert.equal(result.products[0].price, 80.25);
});

test('cart review uses sale prices and availability, with confirmation on the website', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ result: { data: { items: [{
      product, quantity: 3, variantId: 'v1', requiresVariant: true,
      variant: { color: 'red', size: null, stockQty: 2 },
    }] } } }));
  const cart = await getCheckoutData('session');
  assert.equal(cart.items[0].available, false);
  assert.equal(cart.subtotalBeforeCouponsAndDelivery, 240.75);
  assert.equal(cart.checkoutUrl, '/checkout');
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(new URL(url).pathname, '/trpc/cart.getCart');
  assert.equal(init.headers.Authorization, 'Bearer session');
  assert.equal(init.method ?? 'GET', 'GET');
});

test('order lookup excludes private contact and payment details from model context', async (t) => {
  const order = { id: 'ord1', status: 'SHIPPED', totalAmount: '90.25', createdAt: '2026-01-01', items: [] };
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ result: { data: { ...order, shippingAddress: 'private', user: {}, payments: [] } } }));
  assert.deepEqual((await getOrderDetails('ord1', 'session')).order, order);
});
