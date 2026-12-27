import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class NotificationQueueService {
  constructor(@InjectQueue('notifications') private notificationQueue: Queue) {}

  async enqueueOrderEmail(data: { orderId: string }) {
    await this.notificationQueue.add('order-email', data, {
      priority: 1,
      jobId: 'email-' + data.orderId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { age: 604800 },
      removeOnFail: { age: 7 * 86400, count: 500 },
    });
  }

  async enqueueOrderWhatsApp(data: {
    orderId: string;
    userId: string;
    amount: number;
    phone?: string | null;
  }) {
    await this.notificationQueue.add('order-whatsapp', data, {
      priority: 2,
      jobId: 'whatsapp-' + data.orderId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: { age: 604800 },
      removeOnFail: { age: 7 * 86400, count: 500 },
    });
  }

  async enqueueMarketingMessage(data: {
    phone: string;
    message: string;
    delayMs?: number;
  }) {
    await this.notificationQueue.add('marketing-message', data, {
      priority: 3, // Low priority
      delay: data.delayMs || 0, // Delay message to avoid spam bans
      attempts: 2,
      backoff: { type: 'exponential', delay: 10000 },
      removeOnComplete: { age: 86400, count: 1000 },
      removeOnFail: { age: 7 * 86400, count: 500 },
    });
  }

  async enqueueAbandonedCartWhatsApp(data: { userId: string; phone: string }) {
    await this.notificationQueue.add('abandoned-cart-whatsapp', data, {
      priority: 2,
      jobId: `abandoned-${data.userId}-${new Date().toISOString().slice(0, 10)}`,
      attempts: 2,
      backoff: { type: 'exponential', delay: 10000 },
      removeOnComplete: { age: 86400 },
      removeOnFail: { age: 7 * 86400, count: 500 },
    });
  }

  async enqueueDeliveryAssignment(data: { orderId: string }) {
    await this.notificationQueue.add('assign-delivery', data, {
      jobId: `assign-${data.orderId}`,
      priority: 1,
      delay: 15000, // Retry in 15 seconds
      attempts: 5,
      backoff: { type: 'exponential', delay: 10000 },
      removeOnComplete: true,
      removeOnFail: { age: 7 * 86400, count: 500 },
    });
  }
}
