import { createHmac, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { MembershipService } from './membership.service';
import type { PrismaService } from './prisma.service';

const secret = 'test-membership-secret';
const previous = process.env.RAZORPAY_KEY_SECRET;
beforeAll(() => {
  process.env.RAZORPAY_KEY_SECRET = secret;
});
afterAll(() => {
  if (previous === undefined) delete process.env.RAZORPAY_KEY_SECRET;
  else process.env.RAZORPAY_KEY_SECRET = previous;
});

function setup(userId = 'customer', planId = 'vip', db?: PrismaClient) {
  const paymentId = randomUUID();
  const orderId = randomUUID();
  const input = {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: createHmac('sha256', secret)
      .update(orderId + '|' + paymentId)
      .digest('hex'),
  };
  const order = {
    id: orderId,
    amount: 49900,
    currency: 'INR',
    status: 'paid',
    notes: { type: 'MEMBERSHIP', userId, planId, durationDays: '30' },
  };
  const payment = {
    id: paymentId,
    order_id: orderId,
    currency: 'INR',
    amount: 49900,
    amount_refunded: 0,
    status: 'captured',
  };
  const client = db ?? {
    userMembership: { findFirst: jest.fn().mockResolvedValue(null) },
  };
  const service = new MembershipService(
    Object.assign(client, {
      $primary: () => client,
    }) as unknown as PrismaService,
  );
  jest
    .spyOn(service['razorpay'].orders, 'fetch')
    .mockImplementation(jest.fn().mockResolvedValue(order));
  jest
    .spyOn(service['razorpay'].payments, 'fetch')
    .mockImplementation(jest.fn().mockResolvedValue(payment));
  return { service, order, payment, input };
}

it.each([
  { status: 'authorized' },
  { amount: 1 },
  { order_id: 'other' },
  { currency: 'USD' },
  { amount_refunded: 100 },
])(
  'rejects incomplete or mismatched membership settlement %j',
  async (change) => {
    const { service, payment, input } = setup();
    Object.assign(payment, change);
    await expect(
      service.verifyMembershipPayment('customer', input),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  },
);

it.each([{ type: 'SALE' }, { userId: 'other' }])(
  'checks payment purpose and owner %j',
  async (change) => {
    const { service, order, input } = setup();
    Object.assign(order.notes, change);
    await expect(
      service.verifyMembershipPayment('customer', input),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  },
);

(process.env.TEST_DATABASE_URL ? it : it.skip)(
  'applies concurrent retries once and preserves the remaining membership term',
  async () => {
    const db = new PrismaClient({
      adapter: new PrismaPg({
        connectionString: process.env.TEST_DATABASE_URL,
      }),
    });
    const prior = new Date(Date.now() + 7 * 86400000);
    const user = await db.user.create({
      data: { isMember: true, membershipExpiresAt: prior },
    });
    const plan = await db.membershipPlan.create({
      data: { price: 700, durationDays: 365, isActive: false },
    });
    try {
      const { service, input } = setup(user.id, plan.id, db);
      const verify = () => service.verifyMembershipPayment(user.id, input);
      const results = await Promise.all([verify(), verify()]);
      const expires = new Date(prior.getTime() + 30 * 86400000);
      expect(results.map((r) => r.expiresAt)).toEqual([expires, expires]);
      expect(
        await db.userMembership.count({ where: { userId: user.id } }),
      ).toBe(1);
      const row = await db.userMembership.findFirstOrThrow({
        where: { userId: user.id },
      });
      expect(Number(row.amount)).toBe(499);
      expect(row.startDate).toEqual(prior);
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
          .membershipExpiresAt,
      ).toEqual(expires);
      await expect(
        service.verifyMembershipPayment('other', input),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    } finally {
      await db.user.delete({ where: { id: user.id } });
      await db.membershipPlan.delete({ where: { id: plan.id } });
      await db.$disconnect();
    }
  },
);
