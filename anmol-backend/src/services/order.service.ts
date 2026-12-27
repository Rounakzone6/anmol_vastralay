import { pageOptions, type StaffListInput } from '@backend/models/staff-list';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@backend/services/prisma.service';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import Razorpay from 'razorpay';
import { FulfillmentService } from './fulfillment.service';
import { createHash } from 'node:crypto';
import {
  CreateOrderSchema,
  UpdateOrderStatusSchema,
} from '@backend/models/order.model';
import { InvoiceService } from '@backend/services/invoice.service';
import { CartService } from '@backend/services/cart.service';

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);
  private razorpay: Razorpay;

  constructor(
    private readonly prisma: PrismaService,
    private readonly invoiceService: InvoiceService,
    private readonly eventEmitter: EventEmitter2,
    private readonly cartService: CartService,
    private readonly fulfillment: FulfillmentService,
  ) {
    this.razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID || 'dummy_key_id',
      key_secret: process.env.RAZORPAY_KEY_SECRET || 'dummy_key_secret',
    });
  }

  async createOrder(userId: string, input: z.infer<typeof CreateOrderSchema>) {
    const checkoutKey = input.idempotencyKey
      ? createHash('sha256')
          .update(JSON.stringify([userId, input.idempotencyKey]))
          .digest('hex')
      : null;
    if (checkoutKey) {
      const prior = await this.prisma.$primary().order.findUnique({
        where: { checkoutKey },
        include: { payments: true },
      });
      if (prior) {
        const payment = prior.payments[0];
        if (
          prior.status === 'CANCELLED' ||
          payment?.paymentMethod !== input.paymentMethod ||
          (input.expectedAmountPaise !== undefined &&
            Math.round(Number(prior.totalAmount) * 100) !==
              input.expectedAmountPaise)
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Review your previous order before retrying.',
          });
        }
        if (
          input.paymentMethod === 'RAZORPAY' &&
          (!payment.gatewayOrderId || payment.status === 'COMPLETED')
        ) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Check your order status before paying again.',
          });
        }
        return {
          orderId: prior.id,
          method: input.paymentMethod,
          amount: Number(prior.totalAmount),
          razorpayOrderId: payment.gatewayOrderId,
        };
      }
    }
    // 1. Get user cart from Redis via CartService
    const cart = await this.cartService.getCart(userId);

    if (!cart || cart.items.length === 0) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Cart is empty' });
    }

    // CartService hydrates all variants in one primary read. Guard writes again below.
    let subtotalPaise = 0;
    for (const item of cart.items) {
      if (
        !item.product.isActive ||
        (item.requiresVariant && !item.variant) ||
        (item.variantId && !item.variant) ||
        (item.variant && item.variant.stockQty < item.quantity)
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Review availability in your bag for ' + item.product.name,
        });
      }
      subtotalPaise +=
        Math.round(item.product.sellingPrice * 100) * item.quantity;
    }

    // 2.0 Apply Coupon Discount if provided (all calculations in integer paise)
    let discountPaise = 0;
    let appliedCoupon: string | null = null;
    if (input.couponCode) {
      const coupon = this.validateCoupon(input.couponCode);
      if (!coupon.valid) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Invalid or expired coupon code: ${input.couponCode}`,
        });
      }
      discountPaise = Math.round(
        (subtotalPaise * coupon.discountPercent) / 100,
      );
      appliedCoupon = coupon.code;
    }
    const discountAmount = discountPaise / 100;
    const afterDiscountPaise = Math.max(0, subtotalPaise - discountPaise);

    // 2.1 Check customer membership status:
    // Members get Free Delivery (₹0).
    // Non-members pay delivery fee configured in MembershipPlan (default ₹20).
    const user = await this.prisma.$primary().user.findUnique({
      where: { id: userId },
      select: { isMember: true, membershipExpiresAt: true },
    });

    const isMember = Boolean(
      user?.isMember &&
      user.membershipExpiresAt &&
      user.membershipExpiresAt > new Date(),
    );

    let deliveryFeePaise = 0;
    if (!isMember) {
      const plan = await this.prisma.$primary().membershipPlan.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      deliveryFeePaise = Math.round(Number(plan?.deliveryCharge ?? 20) * 100);
    }
    const deliveryFee = deliveryFeePaise / 100;
    const totalPaise = afterDiscountPaise + deliveryFeePaise;
    const totalAmount = totalPaise / 100;

    if (input.paymentMethod === 'RAZORPAY' && totalPaise < 100) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Minimum online payment amount is ₹1.',
      });
    }
    if (
      input.expectedAmountPaise !== undefined &&
      input.expectedAmountPaise !== totalPaise
    ) {
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Prices changed. Refresh your bag and review the total.',
      });
    }

    // 3. Create order in transaction without holding external gateway calls
    const createdOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          userId,
          totalAmount,
          checkoutKey,
          discountAmount,
          deliveryFee,
          fulfillmentPending: input.paymentMethod === 'COD',
          shippingAddress: input.shippingAddress,
          status: input.paymentMethod === 'COD' ? 'PROCESSING' : 'PENDING',
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              quantity: item.quantity,
              price: item.product.sellingPrice,
            })),
          },
          statusHistory: {
            create: {
              status: input.paymentMethod === 'COD' ? 'PROCESSING' : 'PENDING',
              note: appliedCoupon
                ? `Order placed with coupon ${appliedCoupon} (-₹${discountAmount})`
                : 'Order placed successfully',
            },
          },
        },
      });

      // Payment record initially created inside transaction
      await tx.payment.create({
        data: {
          orderId: order.id,
          userId,
          amount: totalAmount,
          status: 'PENDING',
          paymentMethod: input.paymentMethod,
        },
      });

      // Deduct inventory for COD orders atomically with conditional stock check (Strict CP)
      if (input.paymentMethod === 'COD') {
        for (const item of cart.items) {
          if (item.variantId) {
            const updated = await tx.productVariant.updateMany({
              where: {
                id: item.variantId,
                productId: item.productId,
                stockQty: { gte: item.quantity },
              },
              data: { stockQty: { decrement: item.quantity } },
            });

            if (updated.count === 0) {
              throw new TRPCError({
                code: 'CONFLICT',
                message: `Stock was claimed by another customer for "${item.product.name}". Order aborted.`,
              });
            }
          }
        }
      }

      return order;
    });

    // 4. Handle Razorpay order creation OUTSIDE database transaction
    let razorpayOrderId: string | null = null;
    if (input.paymentMethod === 'RAZORPAY') {
      try {
        const rpOrder = await this.razorpay.orders.create({
          amount: totalPaise, // amount in paise
          currency: 'INR',
          receipt: createdOrder.id,
        });
        razorpayOrderId = rpOrder.id;
      } catch (err: any) {
        this.logger.error(
          `Razorpay order creation failed for order ${createdOrder.id}: ${err?.message || err}`,
        );
        await this.prisma.$transaction([
          this.prisma.payment.updateMany({
            where: { orderId: createdOrder.id, paymentMethod: 'RAZORPAY' },
            data: { status: 'FAILED' },
          }),
          this.prisma.order.update({
            where: { id: createdOrder.id },
            data: {
              status: 'CANCELLED',
              checkoutKey: null,
              statusHistory: {
                create: {
                  status: 'CANCELLED',
                  note: 'Payment gateway order initiation failed',
                },
              },
            },
          }),
        ]);
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message:
            'Unable to initiate payment with payment gateway. Please try again.',
        });
      }

      await this.prisma.payment.updateMany({
        where: { orderId: createdOrder.id, paymentMethod: 'RAZORPAY' },
        data: {
          transactionId: razorpayOrderId,
          gatewayOrderId: razorpayOrderId,
        },
      });
    }

    const result = {
      orderId: createdOrder.id,
      method: input.paymentMethod,
      razorpayOrderId,
      amount: totalAmount,
    };

    if (input.paymentMethod === 'COD')
      await this.fulfillment.publish(result.orderId);
    return result;
  }

  async getOrderHistory(userId: string) {
    return this.prisma.$primary().order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        reconciliationNote: true,
        totalAmount: true,
        shippingAddress: true,
        invoiceUrl: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            quantity: true,
            price: true,
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                images: {
                  take: 1,
                  select: { url: true, altText: true },
                  orderBy: { sortOrder: 'asc' },
                },
              },
            },
            variant: {
              select: { id: true, color: true, size: true },
            },
          },
        },
        statusHistory: {
          select: { id: true, status: true, note: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async getOrderDetails(userId: string, orderId: string) {
    const order = await this.prisma.$primary().order.findFirst({
      where: { id: orderId, userId },
      select: {
        id: true,
        userId: true,
        status: true,
        reconciliationNote: true,
        totalAmount: true,
        deliveryFee: true,
        discountAmount: true,
        shippingAddress: true,
        invoiceUrl: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            quantity: true,
            price: true,
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                images: {
                  take: 1,
                  select: { url: true, altText: true },
                  orderBy: { sortOrder: 'asc' },
                },
              },
            },
            variant: {
              select: { id: true, color: true, size: true },
            },
          },
        },
        payments: {
          select: {
            id: true,
            amount: true,
            status: true,
            paymentMethod: true,
            createdAt: true,
          },
        },
        user: { select: { name: true, email: true, phone: true } },
        statusHistory: {
          select: { id: true, status: true, note: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order || (userId && order.userId !== userId)) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Order not found' });
    }

    return order;
  }

  async generateInvoice(userId: string | undefined, orderId: string) {
    return this.invoiceService.generateInvoice(userId, orderId);
  }

  async adminGetOrders(input?: StaffListInput) {
    const match = { contains: input?.search, mode: 'insensitive' as const };
    return this.prisma.order.findMany({
      ...pageOptions(input),
      where: {
        ...(input?.reviewOnly ? { reconciliationNote: { not: null } } : {}),
        ...(input?.search
          ? {
              OR: [
                { id: match },
                { user: { name: match } },
                { user: { phone: match } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        status: true,
        reconciliationNote: true,
        totalAmount: true,
        createdAt: true,
        invoiceUrl: true,
        user: { select: { name: true, phone: true } },
        _count: { select: { items: true } },
      },
    });
  }

  private async changeOrderStatus(
    input: z.infer<typeof UpdateOrderStatusSchema>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${input.orderId} FOR UPDATE`;
      const record = await tx.order.findUnique({
        where: { id: input.orderId },
        include: {
          payments: { select: { paymentMethod: true, status: true } },
        },
      });
      if (!record) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Order not found' });
      }
      const { payments, ...current } = record;
      if (current.status === input.status) {
        return { order: current, changed: false };
      }
      const allowedTransitions: Record<string, string[]> = {
        PENDING: ['PROCESSING', 'CANCELLED'],
        PROCESSING: ['SHIPPED', 'DELIVERED', 'CANCELLED'],
        SHIPPED: ['DELIVERED', 'RETURNED', 'REPLACED'],
        DELIVERED: ['RETURNED', 'REPLACED'],
        RETURNED: [],
        REPLACED: [],
        CANCELLED: [],
      };
      const allowed = allowedTransitions[current.status] ?? [];
      if (!allowed.includes(input.status)) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: `Order cannot move from ${current.status} to ${input.status}.`,
        });
      }
      const cancelling = input.status === 'CANCELLED';
      if (
        (current.reconciliationNote && !cancelling) ||
        (current.status === 'PENDING' &&
          payments.some((p) => p.paymentMethod === 'RAZORPAY') &&
          !cancelling)
      ) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Online payment or stock reconciliation is pending.',
        });
      }
      const paidOnline = payments.some(
        (p) => p.paymentMethod === 'RAZORPAY' && p.status === 'COMPLETED',
      );
      // Only processing orders have allocated, unshipped stock. The order
      // lock makes returning it and recording the cancellation one operation.
      if (
        cancelling &&
        current.source === 'ONLINE' &&
        current.status === 'PROCESSING' &&
        (paidOnline || payments.some((p) => p.paymentMethod === 'COD'))
      ) {
        const lines = await tx.orderItem.findMany({
          where: { orderId: current.id, variantId: { not: null } },
          select: { variantId: true, productId: true, quantity: true },
          orderBy: { variantId: 'asc' },
        });
        for (const line of lines) {
          await tx.productVariant.update({
            where: { id: line.variantId!, productId: line.productId },
            data: { stockQty: { increment: line.quantity } },
          });
        }
      }

      const order = await tx.order.update({
        where: { id: input.orderId },
        data: {
          status: input.status,
          ...(cancelling && { fulfillmentPending: false }),
          ...(cancelling &&
            paidOnline && {
              reconciliationNote:
                'Paid order cancelled. Review refund with Razorpay.',
            }),
          statusHistory: {
            create: {
              status: input.status,
              note: `Order marked ${input.status.toLowerCase()}`,
            },
          },
        },
      });
      return { order, changed: true };
    });
  }

  async adminUpdateOrderStatus(input: z.infer<typeof UpdateOrderStatusSchema>) {
    return (await this.changeOrderStatus(input)).order;
  }

  // After the transaction completes, emit events based on the new status
  async adminUpdateOrderStatusWithEvents(
    input: z.infer<typeof UpdateOrderStatusSchema>,
  ) {
    const { order, changed } = await this.changeOrderStatus(input);
    if (!changed) return order;

    if (input.status === 'PROCESSING') {
      this.eventEmitter.emit('order.processing', { orderId: order.id });
    } else if (
      ['DELIVERED', 'CANCELLED', 'RETURNED', 'REPLACED'].includes(input.status)
    ) {
      this.eventEmitter.emit('order.completed', { orderId: order.id });
    }

    return order;
  }

  validateCoupon(code: string) {
    const norm = (code || '').trim().toUpperCase();
    if (norm === 'COMEBACK15') {
      return {
        valid: true,
        code: 'COMEBACK15',
        discountPercent: 15,
        description: '15% Welcome Back Special Discount',
      };
    }
    if (norm === 'COMEBACK5') {
      return {
        valid: true,
        code: 'COMEBACK5',
        discountPercent: 5,
        description: '5% Cart Recovery Discount',
      };
    }
    return {
      valid: false,
      code: norm,
      discountPercent: 0,
      description: 'Invalid or expired coupon code',
    };
  }
}
