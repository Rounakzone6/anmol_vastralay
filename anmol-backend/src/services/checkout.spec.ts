import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { CartService } from './cart.service';
import { OrderService } from './order.service';
import { redis } from '@backend/config/redis.config';
import type { PrismaService } from './prisma.service';
import type { FulfillmentService } from './fulfillment.service';
import type { InvoiceService } from './invoice.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ticketRouter } from '@backend/routers/ticket.router';
import type { TRPCContext } from '@backend/config/trpc.config';

jest.mock('@nestjs/event-emitter', () => ({ EventEmitter2: class {} }));
jest.mock('./fulfillment.service', () => ({ FulfillmentService: class {} }));
jest.mock('./invoice.service', () => ({ InvoiceService: class {} }));
jest.mock('@backend/config/redis.config', () => ({
  redis: { hgetall: jest.fn() },
}));

(process.env.TEST_DATABASE_URL ? describe : describe.skip)(
  'Order and support persistence',
  () => {
    const db = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: process.env.TEST_DATABASE_URL,
      }),
    });
    const prisma = Object.assign(db, {
      $primary: () => db,
    }) as unknown as PrismaService;
    afterAll(() => db.$disconnect());

    it('persists an anonymous message once and denies guest access to the inbox', async () => {
      const caller = ticketRouter.createCaller({
        prisma: db,
        user: null,
      } as TRPCContext);
      const input = {
        requestId: randomUUID(),
        name: 'Guest',
        email: 'test@example.invalid',
        phone: '',
        message: 'Sizing help',
      };
      const receipt = await caller.contact(input);
      try {
        expect(await caller.contact(input)).toEqual(receipt);
        expect(
          await db.ticketMessage.count({ where: { ticketId: receipt.id } }),
        ).toBe(1);
        await expect(caller.getTickets()).rejects.toMatchObject({
          code: 'UNAUTHORIZED',
        });
      } finally {
        await db.supportTicket.delete({ where: { id: receipt.id } });
      }
    });

    it.each([
      { status: 'PENDING', paid: false, expectedStock: 1 },
      { status: 'PROCESSING', paid: true, expectedStock: 3 },
      { status: 'SHIPPED', paid: true, expectedStock: 1 },
    ] as const)(
      'cancels a $status Razorpay order without inventing stock or refunds',
      async ({ status, paid, expectedStock }) => {
        const key = randomUUID();
        const user = await db.user.create({ data: { name: 'QA' } });
        const product = await db.product.create({
          data: {
            name: 'QA',
            slug: key,
            kind: 'SAREE',
            netPrice: 100,
            category: { create: { name: key, slug: key } },
            variants: { create: { color: 'Red', stockQty: 1 } },
          },
          include: { variants: true },
        });
        const variant = product.variants[0];
        const service = new OrderService(
          prisma,
          {} as InvoiceService,
          new EventEmitter2(),
          new CartService(prisma),
          {} as FulfillmentService,
        );
        try {
          const order = await db.order.create({
            data: {
              userId: user.id,
              totalAmount: 200,
              shippingAddress: 'QA only',
              status,
              items: {
                create: {
                  productId: product.id,
                  variantId: variant.id,
                  quantity: 2,
                  price: 100,
                },
              },
              payments: {
                create: {
                  userId: user.id,
                  paymentMethod: 'RAZORPAY',
                  amount: 200,
                  status: paid ? 'COMPLETED' : 'PENDING',
                },
              },
            },
          });
          if (status !== 'PROCESSING') {
            await expect(
              service.adminUpdateOrderStatus({
                orderId: order.id,
                status: 'PROCESSING',
              }),
            ).rejects.toMatchObject({ code: 'CONFLICT' });
          }
          const cancelled = await service.adminUpdateOrderStatus({
            orderId: order.id,
            status: 'CANCELLED',
          });
          expect(Boolean(cancelled.reconciliationNote)).toBe(paid);
          expect(
            await db.productVariant.findUniqueOrThrow({
              where: { id: variant.id },
            }),
          ).toMatchObject({ stockQty: expectedStock });
          expect(
            await db.payment.findFirstOrThrow({ where: { orderId: order.id } }),
          ).toMatchObject({ status: paid ? 'COMPLETED' : 'PENDING' });
        } finally {
          await db.payment.deleteMany({ where: { userId: user.id } });
          await db.order.deleteMany({ where: { userId: user.id } });
          await db.product.delete({ where: { id: product.id } });
          await db.category.delete({ where: { id: product.categoryId } });
          await db.user.delete({ where: { id: user.id } });
        }
      },
    );

    it('prices a COD sale and restores its stock once under concurrent cancellation', async () => {
      const key = randomUUID();
      const user = await db.user.create({
        data: {
          name: 'QA',
          isMember: true,
          membershipExpiresAt: new Date(Date.now() + 86400000),
        },
      });
      const product = await db.product.create({
        data: {
          name: 'QA',
          slug: key,
          kind: 'SAREE',
          netPrice: 134.87,
          discountPercent: 20,
          isActive: true,
          category: { create: { name: key, slug: key } },
          variants: { create: { color: 'Red', stockQty: 2 } },
        },
        include: { variants: true },
      });
      const variant = product.variants[0];
      jest
        .spyOn(redis, 'hgetall')
        .mockResolvedValue({ [product.id + '::' + variant.id]: '1' });
      const publish = jest.fn();
      const emit = jest.fn();
      const service = new OrderService(
        prisma,
        {} as InvoiceService,
        { emit } as unknown as EventEmitter2,
        new CartService(prisma),
        { publish } as unknown as FulfillmentService,
      );
      const input = {
        shippingAddress: 'QA only',
        paymentMethod: 'COD' as const,
        idempotencyKey: key,
        couponCode: 'COMEBACK15',
        // 20% off yields 10790 paise. The coupon rounds 1618.5 paise up.
        expectedAmountPaise: 9171,
      };
      try {
        await expect(
          service.createOrder(user.id, {
            ...input,
            expectedAmountPaise: 9172,
          }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        const sale = await service.createOrder(user.id, input);
        expect(sale.amount).toBe(91.71);
        expect(await service.createOrder(user.id, input)).toEqual(sale);
        expect(await db.order.count({ where: { userId: user.id } })).toBe(1);
        expect(
          (
            await db.productVariant.findUniqueOrThrow({
              where: { id: variant.id },
            })
          ).stockQty,
        ).toBe(1);
        expect(publish).toHaveBeenCalledTimes(1);
        const details = await service.getOrderDetails(user.id, sale.orderId);
        expect(Number(details.discountAmount)).toBe(16.19);
        expect(Number(details.deliveryFee)).toBe(0);

        const cancel = () =>
          service.adminUpdateOrderStatusWithEvents({
            orderId: sale.orderId,
            status: 'CANCELLED',
          });
        const cancelled = await Promise.all([cancel(), cancel()]);
        for (const order of cancelled) {
          expect(order).toMatchObject({
            status: 'CANCELLED',
            fulfillmentPending: false,
            reconciliationNote: null,
          });
        }
        expect(emit).toHaveBeenCalledTimes(1);
        expect(emit).toHaveBeenCalledWith('order.completed', {
          orderId: sale.orderId,
        });
        await expect(
          service.adminUpdateOrderStatusWithEvents({
            orderId: sale.orderId,
            status: 'PROCESSING',
          }),
        ).rejects.toMatchObject({ code: 'CONFLICT' });
        expect(
          await db.productVariant.findUniqueOrThrow({
            where: { id: variant.id },
          }),
        ).toMatchObject({ stockQty: 2 });
        expect(
          await db.orderStatusHistory.count({
            where: { orderId: sale.orderId, status: 'CANCELLED' },
          }),
        ).toBe(1);
      } finally {
        await db.payment.deleteMany({ where: { userId: user.id } });
        await db.order.deleteMany({ where: { userId: user.id } });
        await db.product.delete({ where: { id: product.id } });
        await db.category.delete({ where: { id: product.categoryId } });
        await db.user.delete({ where: { id: user.id } });
      }
    });
  },
);
