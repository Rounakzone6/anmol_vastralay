import { Injectable } from '@nestjs/common';
import { PrismaService } from '@backend/services/prisma.service';
import { TRPCError } from '@trpc/server';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { z } from 'zod';
import {
  UpdateMembershipPlanSchema,
  VerifyMembershipPaymentSchema,
} from '@backend/models/membership.model';

export const DEFAULT_VIP_BENEFITS = [
  'Free Delivery on ALL orders (Save ₹20/order)',
  'Priority 24h Express Dispatch & Packaging',
  'VIP Early Access to Festive Sales & New Drops',
  'Dedicated VIP WhatsApp Styling & Support',
  'Special Birthday Surprise Gift Voucher',
];

@Injectable()
export class MembershipService {
  private readonly razorpay: Razorpay;

  constructor(private readonly prisma: PrismaService) {
    this.razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID || 'dummy_key_id',
      key_secret: process.env.RAZORPAY_KEY_SECRET || 'dummy_key_secret',
    });
  }

  /**
   * Get current active membership plan (Public)
   */
  async getPlan() {
    let plan = await this.prisma.$primary().membershipPlan.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!plan) {
      if (process.env.NODE_ENV === 'production') {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message:
            'No active VIP membership plan configured. Please configure a plan in Admin settings.',
        });
      }

      // Safe non-production seed: ₹499 instead of ₹1
      plan = await this.prisma.membershipPlan.create({
        data: {
          name: 'Anmol VIP Royal Club',
          price: 499.0,
          durationDays: 365,
          deliveryCharge: 20.0,
          benefits: DEFAULT_VIP_BENEFITS,
          isActive: true,
        },
      });
    }

    return {
      id: plan.id,
      name: plan.name,
      price: Number(plan.price),
      durationDays: plan.durationDays,
      deliveryCharge: Number(plan.deliveryCharge),
      benefits: plan.benefits,
      isActive: plan.isActive,
    };
  }

  /**
   * Check membership status for a user
   */
  async getMyMembership(userId: string) {
    const user = await this.prisma.$primary().user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        isMember: true,
        membershipExpiresAt: true,
      },
    });

    if (!user) {
      return { isMember: false, expiresAt: null, daysLeft: 0 };
    }

    const now = new Date();
    const isMember = Boolean(
      user.isMember &&
      user.membershipExpiresAt &&
      user.membershipExpiresAt > now,
    );

    let daysLeft = 0;
    if (isMember && user.membershipExpiresAt) {
      daysLeft = Math.ceil(
        (user.membershipExpiresAt.getTime() - now.getTime()) /
          (1000 * 60 * 60 * 24),
      );
    }

    return {
      isMember,
      expiresAt: user.membershipExpiresAt,
      daysLeft: Math.max(0, daysLeft),
    };
  }

  /**
   * Create Razorpay order to purchase membership subscription
   */
  async createMembershipOrder(userId: string) {
    const plan = await this.getPlan();
    const amountInPaise = Math.round(plan.price * 100);

    const rpOrder = await this.razorpay.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt: `mb_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`,
      notes: {
        type: 'MEMBERSHIP',
        userId,
        planId: plan.id,
        durationDays: String(plan.durationDays),
      },
    });

    return {
      razorpayOrderId: rpOrder.id,
      amount: plan.price,
      currency: 'INR',
      plan,
    };
  }

  /**
   * Verify Razorpay payment and activate VIP membership
   */
  async verifyMembershipPayment(
    userId: string,
    input: z.infer<typeof VerifyMembershipPaymentSchema>,
  ) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Payment verification secret is not configured',
      });
    }

    // 1. Verify cryptographic signature
    const generatedSignature = crypto
      .createHmac('sha256', secret)
      .update(input.razorpay_order_id + '|' + input.razorpay_payment_id)
      .digest('hex');

    const suppliedSignature = Buffer.from(input.razorpay_signature, 'utf8');
    const expectedSignature = Buffer.from(generatedSignature, 'utf8');

    if (
      suppliedSignature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
    ) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Invalid payment signature',
      });
    }

    const paymentId = input.razorpay_payment_id;
    const orderId = input.razorpay_order_id;
    const alreadyActivated = (record: { userId: string; endDate: Date }) => {
      if (record.userId !== userId) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Payment belongs to another account.',
        });
      }
      return {
        success: true,
        message: 'VIP membership is already activated for this transaction.',
        expiresAt: record.endDate,
        transactionId: paymentId,
      };
    };
    const previous = await this.prisma.$primary().userMembership.findFirst({
      where: { transactionId: paymentId },
    });
    if (previous) return alreadyActivated(previous);

    // The provider retains the original terms even if a cache expires or the plan changes.
    const [order, payment] = await Promise.all([
      this.razorpay.orders.fetch(orderId),
      this.razorpay.payments.fetch(paymentId),
    ]).catch(() => {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message:
          'Cannot confirm payment yet. Retry verification without paying again.',
      });
    });
    const notes = order.notes;
    if (
      order.id !== orderId ||
      notes?.type !== 'MEMBERSHIP' ||
      notes.userId !== userId ||
      typeof notes.planId !== 'string'
    ) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Membership order does not match your account.',
      });
    }
    const amount = Number(order.amount);
    if (
      payment.id !== paymentId ||
      payment.order_id !== orderId ||
      payment.status !== 'captured' ||
      order.status !== 'paid' ||
      order.currency !== 'INR' ||
      payment.currency !== 'INR' ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      Number(payment.amount) !== amount ||
      Number(payment.amount_refunded ?? 0) !== 0
    ) {
      throw new TRPCError({
        code: 'CONFLICT',
        message:
          'Full payment has not been confirmed. Check the transaction before paying again.',
      });
    }
    const planId = notes.planId;
    // Older orders did not record the term. Only use their original plan at the same price.
    const legacyPlan =
      notes.durationDays == null
        ? await this.prisma
            .$primary()
            .membershipPlan.findUnique({ where: { id: planId } })
        : null;
    const durationDays = Number(notes.durationDays ?? legacyPlan?.durationDays);
    if (
      !Number.isSafeInteger(durationDays) ||
      durationDays < 1 ||
      (legacyPlan && Math.round(Number(legacyPlan.price) * 100) !== amount)
    ) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Please contact support to confirm your membership terms.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      // Serialize both duplicate callbacks and distinct early renewals for this customer.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const existing = await tx.userMembership.findFirst({
        where: { transactionId: paymentId },
      });
      if (existing) return alreadyActivated(existing);
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { isMember: true, membershipExpiresAt: true },
      });
      const now = new Date();
      const startDate =
        user.isMember &&
        user.membershipExpiresAt &&
        user.membershipExpiresAt > now
          ? user.membershipExpiresAt
          : now;
      const expiresAt = new Date(startDate.getTime() + durationDays * 86400000);
      await tx.userMembership.create({
        data: {
          userId,
          planId,
          amount: amount / 100,
          paymentMethod: 'RAZORPAY',
          transactionId: paymentId,
          status: 'ACTIVE',
          startDate,
          endDate: expiresAt,
        },
      });
      await tx.user.update({
        where: { id: userId },
        data: { isMember: true, membershipExpiresAt: expiresAt },
      });
      return {
        success: true,
        message: 'Your VIP membership is active.',
        expiresAt,
        transactionId: paymentId,
      };
    });
  }
  /**
   * Admin: Update membership plan & delivery charge dynamically
   */
  async adminUpdatePlan(input: z.infer<typeof UpdateMembershipPlanSchema>) {
    let plan = await this.prisma.$primary().membershipPlan.findFirst({
      orderBy: { createdAt: 'desc' },
    });

    if (plan) {
      plan = await this.prisma.membershipPlan.update({
        where: { id: plan.id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          price: input.price,
          ...(input.durationDays ? { durationDays: input.durationDays } : {}),
          ...(input.deliveryCharge !== undefined
            ? { deliveryCharge: input.deliveryCharge }
            : {}),
          ...(input.benefits ? { benefits: input.benefits } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
    } else {
      plan = await this.prisma.membershipPlan.create({
        data: {
          name: input.name || 'Anmol VIP Royal Club',
          price: input.price,
          durationDays: input.durationDays || 365,
          deliveryCharge:
            input.deliveryCharge !== undefined ? input.deliveryCharge : 20.0,
          benefits: input.benefits || DEFAULT_VIP_BENEFITS,
          isActive: input.isActive ?? true,
        },
      });
    }

    return {
      success: true,
      message: 'Membership plan updated successfully',
      plan: {
        id: plan.id,
        name: plan.name,
        price: Number(plan.price),
        durationDays: plan.durationDays,
        deliveryCharge: Number(plan.deliveryCharge),
        benefits: plan.benefits,
        isActive: plan.isActive,
      },
    };
  }

  /**
   * Admin: Get all members
   */
  async adminGetMembers() {
    const members = await this.prisma.$primary().userMembership.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        plan: {
          select: {
            name: true,
          },
        },
      },
    });

    const now = new Date();
    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      userName: m.user?.name || 'N/A',
      userEmail: m.user?.email || 'N/A',
      userPhone: m.user?.phone || 'N/A',
      planName: m.plan?.name || 'VIP Club',
      amount: Number(m.amount),
      transactionId: m.transactionId,
      status:
        m.status === 'ACTIVE' && m.endDate < now ? 'EXPIRED' : m.status,
      startDate: m.startDate,
      endDate: m.endDate,
      createdAt: m.createdAt,
    }));
  }
}
