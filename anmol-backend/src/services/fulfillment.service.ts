import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from './prisma.service';
import { NotificationQueueService } from './notification-queue.service';
import { CartService } from './cart.service';

@Injectable()
export class FulfillmentService {
  private readonly logger = new Logger(FulfillmentService.name);
  private isRetrying = false;
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueueService,
    private readonly cart: CartService,
  ) {}

  // The order flag is committed with stock. Queue outages must not reverse a sale.
  @Cron('*/30 * * * * *')
  async retryPending() {
    if (this.isRetrying) return;
    this.isRetrying = true;
    try {
      const pending = await this.prisma.$primary().order.findMany({
        where: { fulfillmentPending: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
        take: 50,
      });
      await Promise.allSettled(pending.map((order) => this.publish(order.id)));
    } finally {
      this.isRetrying = false;
    }
  }

  async publish(orderId: string) {
    try {
      const order = await this.prisma.$primary().order.findUnique({
        where: { id: orderId },
        include: { items: true, user: { select: { phone: true } } },
      });
      if (!order?.fulfillmentPending) return;
      if (order.status !== 'CANCELLED' && !order.reconciliationNote) {
        await this.cart.consume(order.userId, order.items, orderId);
        await this.queue.enqueueOrderEmail({ orderId });
        await this.queue.enqueueOrderWhatsApp({
          orderId,
          userId: order.userId,
          amount: Number(order.totalAmount),
          phone: order.user.phone,
        });
        if (order.status === 'PROCESSING')
          await this.queue.enqueueDeliveryAssignment({ orderId });
      }
      await this.prisma.order.updateMany({
        where: { id: orderId, fulfillmentPending: true },
        data: { fulfillmentPending: false },
      });
    } catch (err) {
      this.logger.warn(
        `Fulfillment pending for order ${orderId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
