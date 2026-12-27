import { pageOptions, type StaffListInput } from '@backend/models/staff-list';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@backend/services/prisma.service';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import crypto from 'crypto';
import { VerifyRazorpayPaymentSchema } from '@backend/models/payment.model';
import { FulfillmentService } from './fulfillment.service';
import Razorpay from 'razorpay';
import { Prisma } from '@prisma/client';

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly fulfillment: FulfillmentService,
  ) {}

  async getPaymentHistory(userId: string) {
    return this.prisma.$primary().payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        orderId: true,
        amount: true,
        status: true,
        paymentMethod: true,
        transactionId: true,
        createdAt: true,
        order: {
          select: { id: true, status: true, totalAmount: true },
        },
      },
    });
  }

  async adminGetPayments(input?: StaffListInput) {
    const match = { contains: input?.search, mode: 'insensitive' as const };
    return this.prisma.$primary().payment.findMany({
      ...pageOptions(input),
      where: {
        ...(input
          ? { paymentMethod: { not: 'COD' }, transactionId: { not: null } }
          : {}),
        ...(input?.search
          ? {
              OR: [
                { orderId: match },
                { transactionId: match },
                { user: { name: match } },
                { user: { phone: match } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        user: { select: { name: true, email: true, phone: true } },
      },
    });
  }

  async verifyRazorpayPayment(
    userId: string,
    input: z.infer<typeof VerifyRazorpayPaymentSchema>,
  ) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Payment verification is not configured',
      });
    }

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

    const payment = await this.prisma.$primary().payment.findFirst({
      where: {
        userId,
        paymentMethod: 'RAZORPAY',
        OR: [
          { gatewayOrderId: input.razorpay_order_id },
          { transactionId: input.razorpay_order_id },
          { transactionId: input.razorpay_payment_id },
        ],
      },
    });
    if (!payment)
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Payment record not found',
      });
    const keyId = process.env.RAZORPAY_KEY_ID;
    if (!keyId) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Payment verification is not configured',
      });
    }
    const gateway = new Razorpay({
      key_id: keyId,
      key_secret: secret,
    });
    let entity;
    try {
      entity = await gateway.payments.fetch(input.razorpay_payment_id);
    } catch {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: 'Unable to verify payment status with payment provider.',
      });
    }
    if (
      entity.order_id !== input.razorpay_order_id ||
      entity.status !== 'captured'
    ) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Awaiting capture. Check your orders before paying again.',
      });
    }
    if (Number(entity.amount_refunded ?? 0) > 0) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'This payment has already been refunded.',
      });
    }
    const result = await this.capture(
      entity.order_id,
      entity.id,
      Number(entity.amount),
      entity.currency,
      userId,
    );
    if (!result)
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Payment not found' });
    return result;
  }

  async recordFailure(gatewayOrderId: string) {
    if (!gatewayOrderId || !gatewayOrderId.trim()) return;
    await this.prisma.payment.updateMany({
      where: {
        paymentMethod: 'RAZORPAY',
        status: 'PENDING',
        OR: [{ gatewayOrderId }, { transactionId: gatewayOrderId }],
      },
      data: { status: 'FAILED' },
    });
  }

  async capture(
    gatewayOrderId: string,
    paymentId: string,
    amountPaise: number,
    currency: string,
    userId?: string,
  ) {
    if (
      !gatewayOrderId ||
      !paymentId ||
      !Number.isSafeInteger(amountPaise) ||
      amountPaise <= 0 ||
      currency !== 'INR'
    ) {
      throw new Error('Incomplete capture receipt');
    }
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: {
          paymentMethod: 'RAZORPAY',
          userId,
          OR: [
            { gatewayOrderId },
            { transactionId: gatewayOrderId },
            { transactionId: paymentId },
          ],
        },
      });
      // Membership payments have a separate lifecycle.
      if (!payment) return null;
      if (
        (payment.gatewayOrderId && payment.gatewayOrderId !== gatewayOrderId) ||
        Math.round(Number(payment.amount) * 100) !== amountPaise
      )
        throw new Error('Capture mismatch');

      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: ['PENDING', 'FAILED'] } },
        data: { status: 'COMPLETED', transactionId: paymentId, gatewayOrderId },
      });
      const saved = await tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
      });
      if (saved.transactionId !== paymentId || saved.status !== 'COMPLETED')
        throw new Error('Unexpected payment state');
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${payment.orderId} FOR UPDATE`;
      const order = await tx.order.findUniqueOrThrow({
        where: { id: payment.orderId },
        include: { items: true },
      });
      if (!claimed.count)
        return { ...saved, review: !!order.reconciliationNote };

      const lines = order.items
        .filter((i) => i.variantId)
        .sort((a, b) => a.variantId!.localeCompare(b.variantId!));
      let note =
        order.status === 'PENDING'
          ? null
          : 'Payment received after order status changed. Review required.';
      if (!note && lines.length) {
        const ids = lines.map((i) => i.variantId!);
        const locked = await tx.$queryRaw<
          { id: string; productId: string; stockQty: number }[]
        >`
          SELECT id, "productId", "stockQty" FROM "ProductVariant"
          WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
        const stock = new Map(locked.map((v) => [v.id, v]));
        for (const item of lines) {
          const variant = stock.get(item.variantId!);
          if (
            !variant ||
            variant.productId !== item.productId ||
            variant.stockQty < item.quantity
          ) {
            note =
              'Payment received. Insufficient stock. Manual review required before dispatch.';
            break;
          }
          variant.stockQty -= item.quantity;
        }
        if (!note)
          for (const item of lines) {
            await tx.productVariant.update({
              where: { id: item.variantId! },
              data: { stockQty: { decrement: item.quantity } },
            });
          }
      }
      const status = note ? order.status : 'PROCESSING';
      await tx.order.update({
        where: { id: order.id },
        data: {
          status,
          fulfillmentPending: !note,
          reconciliationNote: note,
          statusHistory: {
            create: {
              status,
              note: note ?? 'Payment captured and stock allocated',
            },
          },
        },
      });
      return { ...saved, review: !!note };
    });
    if (result && !result.review)
      await this.fulfillment.publish(result.orderId);
    return result;
  }
}
