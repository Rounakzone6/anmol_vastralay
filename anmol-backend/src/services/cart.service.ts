import { withProductPricing } from '@backend/utils/pricing';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@backend/services/prisma.service';
import { TRPCError } from '@trpc/server';
import { redis } from '@backend/config/redis.config';
import { z } from 'zod';
import {
  AddToCartSchema,
  UpdateCartQuantitySchema,
  RemoveFromCartSchema,
} from '@backend/models/cart.model';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  private getCartKey(userId: string) {
    return `cart:${userId}`;
  }

  async getCart(userId: string) {
    const cartKey = this.getCartKey(userId);
    const cartData = await redis.hgetall(cartKey);

    if (!cartData || Object.keys(cartData).length === 0) {
      return { id: `cart-${userId}`, items: [] };
    }

    const itemsToFetch = Object.entries(cartData).map(
      ([field, quantityStr]) => {
        const [productId, variantId] = field.split('::');
        return {
          field,
          productId,
          variantId: variantId || null,
          quantity: parseInt(quantityStr, 10),
        };
      },
    );

    const productIds = itemsToFetch.map((i) => i.productId);
    const products = await this.prisma.$primary().product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        netPrice: true,
        discountPercent: true,
        images: {
          take: 1,
          select: { url: true, altText: true },
          orderBy: { sortOrder: 'asc' },
        },
        variants: {
          select: { id: true, color: true, size: true, stockQty: true },
        },
      },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    const items = itemsToFetch.flatMap((item) => {
      const product = productMap.get(item.productId);
      if (!product) return [];

      let variant: (typeof product.variants)[0] | null = null;
      if (item.variantId) {
        variant = product.variants.find((v) => v.id === item.variantId) || null;
      }

      const { variants, ...productWithoutVariants } = product;

      return [
        {
          id: item.field,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          product: withProductPricing(productWithoutVariants),
          requiresVariant: variants.length > 0,
          variant,
        },
      ];
    });

    return {
      id: `cart-${userId}`,
      items,
    };
  }

  async addToCart(userId: string, input: z.infer<typeof AddToCartSchema>) {
    const product = await this.prisma.$primary().product.findFirst({
      where: { id: input.productId, isActive: true },
      select: {
        id: true,
        variants: { select: { id: true } },
      },
    });
    if (!product) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Product is unavailable',
      });
    }
    if (
      input.variantId &&
      !product.variants.some((v) => v.id === input.variantId)
    ) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Selected variant is unavailable',
      });
    }

    const cartKey = this.getCartKey(userId);
    const field = `${input.productId}::${input.variantId || ''}`;
    const [exists, currentLen, currentQtyRaw] = await Promise.all([
      redis.hexists(cartKey, field),
      redis.hlen(cartKey),
      redis.hget(cartKey, field),
    ]);
    if (!exists && currentLen >= 50) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Your bag cannot hold more than 50 distinct items.',
      });
    }
    const nextQty = (parseInt(currentQtyRaw || '0', 10) || 0) + input.quantity;
    if (nextQty > 99) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Maximum 99 units allowed per item.',
      });
    }

    await redis.hincrby(cartKey, field, input.quantity);
    await redis.expire(cartKey, 30 * 86400);

    // Track update time for Abandoned Cart recovery
    await redis.zadd('carts:updated_at', Date.now(), userId);
    await redis.srem('carts:reminded', userId); // Reset reminder status

    return { success: true, id: field };
  }

  async updateQuantity(
    userId: string,
    input: z.infer<typeof UpdateCartQuantitySchema>,
  ) {
    const cartKey = this.getCartKey(userId);

    if (input.quantity <= 0) {
      await redis.hdel(cartKey, input.cartItemId);
      // Track update
      await redis.zadd('carts:updated_at', Date.now(), userId);
      await redis.srem('carts:reminded', userId);
      return { deleted: true };
    }

    const exists = await redis.hexists(cartKey, input.cartItemId);
    if (!exists) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Cart item not found',
      });
    }

    await redis.hset(cartKey, input.cartItemId, input.quantity);
    await redis.expire(cartKey, 30 * 86400);

    // Track update
    await redis.zadd('carts:updated_at', Date.now(), userId);
    await redis.srem('carts:reminded', userId);

    return { success: true };
  }

  async removeFromCart(
    userId: string,
    input: z.infer<typeof RemoveFromCartSchema>,
  ) {
    const cartKey = this.getCartKey(userId);
    await redis.hdel(cartKey, input.cartItemId);

    // Track update
    await redis.zadd('carts:updated_at', Date.now(), userId);
    await redis.srem('carts:reminded', userId);

    return { success: true };
  }

  async consume(
    userId: string,
    items: { productId: string; variantId: string | null; quantity: number }[],
    orderId: string,
  ) {
    // Atomic replay protection. Keep other items and quantities added after checkout.
    await redis.eval(
      `
      if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
      for i = 2, #ARGV, 2 do
        local qty = tonumber(redis.call('HGET', KEYS[1], ARGV[i]) or '0')
        if qty >= tonumber(ARGV[i+1]) then
          if qty == tonumber(ARGV[i+1]) then redis.call('HDEL', KEYS[1], ARGV[i])
          else redis.call('HINCRBY', KEYS[1], ARGV[i], -tonumber(ARGV[i+1])) end
        end
      end
      if redis.call('HLEN', KEYS[1]) == 0 then
        redis.call('ZREM', 'carts:updated_at', ARGV[1])
        redis.call('SREM', 'carts:reminded', ARGV[1])
      end
      redis.call('SET', KEYS[2], '1', 'EX', 2592000)
      return 1`,
      2,
      this.getCartKey(userId),
      'consumed:' + orderId,
      userId,
      ...items.flatMap((i) => [
        i.productId + '::' + (i.variantId ?? ''),
        String(i.quantity),
      ]),
    );
  }

  async clearCart(userId: string) {
    const cartKey = this.getCartKey(userId);
    await redis.del(cartKey);

    // Remove from tracking
    await redis.zrem('carts:updated_at', userId);
    await redis.srem('carts:reminded', userId);

    return { success: true };
  }
}
