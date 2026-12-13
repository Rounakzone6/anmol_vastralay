import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { PaymentService } from './payment.service';
import type { PrismaService } from './prisma.service';
import type { FulfillmentService } from './fulfillment.service';

jest.mock('./fulfillment.service', () => ({ FulfillmentService: class {} }));
jest.mock('@backend/config/redis.config', () => ({ redis: {} }));

(process.env.TEST_DATABASE_URL ? describe : describe.skip)(
  'Razorpay capture transaction',
  () => {
    const db = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: process.env.TEST_DATABASE_URL,
      }),
    });
    const publish = jest.fn();
    const service = new PaymentService(
      db as PrismaService,
      { publish } as unknown as FulfillmentService,
    );
    afterAll(() => db.$disconnect());

    it.each([0, 1])(
      'handles duplicate captures with %i units of the second variant',
      async (stock) => {
        publish.mockClear();
        const id = randomUUID();
        const user = await db.user.create({ data: { name: 'QA' } });
        const product = await db.product.create({
          data: {
            name: 'QA garment',
            slug: id,
            netPrice: 100,
            kind: 'STANDARD',
            category: { create: { name: id, slug: id } },
            variants: {
              create: [
                { color: 'Red', stockQty: 1 },
                { color: 'Blue', stockQty: stock },
              ],
            },
          },
          include: { variants: true },
        });
        const order = await db.order.create({
          data: {
            userId: user.id,
            totalAmount: 200,
            shippingAddress: 'QA only',
            items: {
              create: product.variants.map((v) => ({
                variantId: v.id,
                productId: product.id,
                quantity: 1,
                price: 100,
              })),
            },
            payments: {
              create: {
                userId: user.id,
                amount: 200,
                paymentMethod: 'RAZORPAY',
                gatewayOrderId: id,
                transactionId: id,
              },
            },
          },
        });
        try {
          await expect(
            service.capture(id, 'pay-' + id, 100, 'INR'),
          ).rejects.toThrow('mismatch');
          await service.recordFailure(id);
          const capture = () => service.capture(id, 'pay-' + id, 20000, 'INR');
          await Promise.all([capture(), capture()]);
          await service.recordFailure(id);
          const saved = await db.order.findUniqueOrThrow({
            where: { id: order.id },
            include: { statusHistory: true, payments: true },
          });
          expect(saved.statusHistory).toHaveLength(1);
          expect(saved.payments[0].status).toBe('COMPLETED');
          expect(saved.status).toBe(stock ? 'PROCESSING' : 'PENDING');
          expect(saved.fulfillmentPending).toBe(Boolean(stock));
          expect(Boolean(saved.reconciliationNote)).toBe(!stock);
          if (!stock) expect(publish).not.toHaveBeenCalled();
          const remaining = await db.productVariant.aggregate({
            where: { productId: product.id },
            _sum: { stockQty: true },
          });
          expect(remaining._sum.stockQty).toBe(stock ? 0 : 1);
        } finally {
          await db.payment.deleteMany({ where: { orderId: order.id } });
          await db.order.delete({ where: { id: order.id } });
          await db.product.delete({ where: { id: product.id } });
          await db.category.delete({ where: { id: product.categoryId } });
          await db.user.delete({ where: { id: user.id } });
        }
      },
    );
  },
);
