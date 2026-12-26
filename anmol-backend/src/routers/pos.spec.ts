import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import type { TRPCContext } from '@backend/config/trpc.config';
import { posRouter } from './pos.router';

jest.mock('@backend/config/redis.config', () => ({
  redis: { get: jest.fn(), set: jest.fn(), incr: jest.fn(() => Date.now()) },
}));

(process.env.TEST_DATABASE_URL ? describe : describe.skip)(
  'Retail counter',
  () => {
    const db = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: process.env.TEST_DATABASE_URL,
      }),
    });
    afterAll(() => db.$disconnect());

    it('protects reporting from customers', async () => {
      const customer = posRouter.createCaller({
        prisma: db,
        user: { role: 'CUSTOMER' },
      } as TRPCContext);
      await expect(customer.getRecentBills()).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });

    it('checks stock, tender, estimate and the split sale reprint against the database', async () => {
      const key = randomUUID();
      const phone = '0' + String(Date.now()).slice(-9);
      const buyer = await db.user.create({
        data: { name: 'Test buyer', phone },
      });
      const caller = posRouter.createCaller({
        prisma: db,
        user: { id: key, role: 'STAFF' },
        services: {},
      } as TRPCContext);
      const product = await db.product.create({
        data: {
          name: 'Test',
          slug: key,
          kind: 'SAREE',
          netPrice: 2000,
          discountPercent: 20,
          isActive: true,
          category: { create: { name: key, slug: key } },
          variants: { create: { sku: key, stockQty: 2, color: 'Red' } },
        },
        include: { variants: true },
      });
      const variant = product.variants[0];
      const input = {
        items: [
          {
            productId: product.id,
            variantId: variant.id,
            quantity: 2,
            price: 1,
          },
        ],
        customerPhone: phone,
        paymentMethod: 'SPLIT' as const,
        discountAmount: 200,
        taxRate: 5 as const,
        expectedAmountPaise: 315000,
        splitPayments: [
          { method: 'CASH' as const, amount: 2000 },
          { method: 'OFFLINE_UPI' as const, amount: 1150 },
        ],
      };
      try {
        await expect(
          caller.createOrder({ ...input, discountAmount: 801 }),
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
        await expect(
          caller.createOrder({ ...input, splitPayments: [] }),
        ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
        await expect(
          caller.createOrder({ ...input, expectedAmountPaise: 1 }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        await expect(
          caller.createOrder({ ...input, isEstimate: true }),
        ).resolves.toMatchObject({ status: 'ESTIMATE' });
        const bill = await caller.createOrder({
          ...input,
          idempotencyKey: key,
        });
        expect(bill.totalAmount).toBe(3150);
        await expect(
          caller.createOrder({ ...input, idempotencyKey: randomUUID() }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(await db.order.count({ where: { userId: buyer.id } })).toBe(1);
        expect(await db.payment.count({ where: { userId: buyer.id } })).toBe(2);
        expect(
          (
            await db.productVariant.findUniqueOrThrow({
              where: { id: variant.id },
            })
          ).stockQty,
        ).toBe(0);
        const history = await caller.getRecentBills({ limit: 50 });
        expect(history.find((row) => row.id === bill.id)).toMatchObject({
          subtotal: 3200,
          discountAmount: 200,
          taxAmount: 150,
          totalAmount: 3150,
          paymentMethod: 'SPLIT',
        });
      } finally {
        await db.payment.deleteMany({ where: { userId: buyer.id } });
        await db.order.deleteMany({ where: { userId: buyer.id } });
        await db.product.delete({ where: { id: product.id } });
        await db.category.delete({ where: { id: product.categoryId } });
        await db.user.delete({ where: { id: buyer.id } });
      }
    });
  },
);
