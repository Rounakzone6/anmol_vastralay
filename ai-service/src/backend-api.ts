import { config } from './config.js';
import { z } from 'zod';

type ProductSearchInput = {
  search?: string;
  categorySlug?: string;
  pageSize: number;
};

function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function trpcQuery(
  procedure: string,
  input: unknown,
  token?: string,
): Promise<unknown> {
  const query = input === undefined
    ? `${config.backendApiUrl}/trpc/${procedure}`
    : `${config.backendApiUrl}/trpc/${procedure}?input=${encodeURIComponent(JSON.stringify(input))}`;
  const response = await fetch(query, {
    headers: authHeaders(token),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) {
    throw new Error(`Backend request failed with status ${response.status}`);
  }
  const body = (await response.json()) as {
    result?: { data?: { json?: unknown } };
  };
  return body.result?.data?.json ?? body.result?.data;
}

const productSchema = z.object({
  name: z.string(),
  sellingPrice: z.number().nonnegative(),
});

const catalog = z.object({
  items: z.array(productSchema.extend({
    id: z.string(),
    slug: z.string(),
    discountPercent: z.number(),
  })),
});

export async function searchProducts(input: ProductSearchInput) {
  const { items } = catalog.parse(await trpcQuery('product.list', input));
  return {
    products: items.map((product) => ({
      id: product.id,
      name: product.name,
      price: product.sellingPrice,
      discount: product.discountPercent,
      link: `/product/${product.slug || product.id}`,
    })),
  };
}

export async function getOrderDetails(orderId: string, token: string) {
  const data = z.object({
    id: z.string(),
    status: z.string(),
    createdAt: z.string(),
    totalAmount: z.union([z.number(), z.string()]),
    items: z.array(z.object({
      product: z.object({ name: z.string() }),
      quantity: z.number(),
    })),
  }).parse(await trpcQuery('order.getOrderDetails', { orderId }, token));
  return { success: true, order: data };
}

const cart = z.object({
  items: z.array(z.object({
    product: productSchema.extend({ isActive: z.boolean() }),
    quantity: z.number().int().positive(),
    requiresVariant: z.boolean(),
    variantId: z.string().nullable(),
    variant: z.object({
      color: z.string().nullable(),
      size: z.string().nullable(),
      stockQty: z.number(),
    }).nullable(),
  })),
});

export async function getCheckoutData(token: string) {
  const { items } = cart.parse(await trpcQuery('cart.getCart', undefined, token));
  const subtotalPaise = items.reduce(
    (sum, item) => sum + Math.round(item.product.sellingPrice * 100) * item.quantity,
    0,
  );
  return {
    items: items.map(({ product, quantity, variant, requiresVariant, variantId }) => ({
      name: product.name,
      price: product.sellingPrice,
      quantity,
      color: variant?.color,
      size: variant?.size,
      available: product.isActive && (variant
        ? variant.stockQty >= quantity
        : !requiresVariant && !variantId),
    })),
    subtotalBeforeCouponsAndDelivery: subtotalPaise / 100,
    checkoutUrl: '/checkout',
  };
}
