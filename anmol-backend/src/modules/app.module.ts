import { timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AuthModule } from '@backend/modules/auth.module';
import { CloudinaryModule } from '@backend/modules/cloudinary.module';
import { PrismaModule } from '@backend/modules/prisma.module';
import { CacheModule } from '@backend/modules/cache.module';
import { HealthModule } from '@backend/modules/health.module';
import { BullModule } from '@nestjs/bullmq';
import { BullBoardModule } from '@bull-board/nestjs';
import { ExpressAdapter } from '@bull-board/express';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { redisUrl } from '@backend/config/redis.config';
import { NotificationQueueService } from '@backend/services/notification-queue.service';
import { NotificationProcessor } from '@backend/processors/notification.processor';
import { AbandonedCartCron } from '@backend/cron/abandoned-cart.cron';
import { CategoryService } from '@backend/services/category.service';
import { ProductService } from '@backend/services/product.service';
import { CartService } from '@backend/services/cart.service';
import { OrderService } from '@backend/services/order.service';
import { FulfillmentService } from '@backend/services/fulfillment.service';
import { PaymentService } from '@backend/services/payment.service';
import { UserService } from '@backend/services/user.service';
import { CustomerService } from '@backend/services/customer.service';
import { BannerService } from '@backend/services/banner.service';
import { OtpService } from '@backend/services/otp.service';
import { ReviewService } from '@backend/services/review.service';
import { WhatsappService } from '@backend/services/whatsapp.service';
import { WhatsappWebService } from '@backend/services/whatsapp-web.service';
import { WebhookController } from '@backend/controllers/webhook.controller';
import { WhatsappController } from '@backend/controllers/whatsapp.controller';
import { ChatController } from '@backend/controllers/chat.controller';
import { ChatbotService } from '@backend/services/chatbot.service';
import { InvoiceService } from '@backend/services/invoice.service';
import { EmailModule } from '@backend/modules/email.module';
import { AiService } from '@backend/services/ai.service';
import { RetargetingService } from '@backend/services/retargeting.service';

import { EventEmitterModule } from '@nestjs/event-emitter';
import { DeliveryAssignmentService } from '@backend/services/delivery-assignment.service';
import { MembershipService } from '@backend/services/membership.service';
import { IdempotencyService } from '@backend/services/idempotency.service';

import { SearchBloomService } from '@backend/services/search-bloom.service';

function bullBoardAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const configuredPass = process.env.BULL_BOARD_PASSWORD?.trim();
  const configuredUser = process.env.BULL_BOARD_USER?.trim() || 'admin';
  const compare = (a: string, b: string) => {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  };

  if (!configuredPass) {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).end('Bull Board disabled: set BULL_BOARD_PASSWORD');
      return;
    }
    const ip = req.ip || req.socket.remoteAddress || '';
    const isLoopback =
      ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
    if (!isLoopback) {
      res.status(403).end('Bull Board restricted to localhost in development');
      return;
    }
    next();
    return;
  }

  const header = req.headers.authorization || '';
  if (header.startsWith('Basic ')) {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    if (sep >= 0) {
      const user = decoded.slice(0, sep);
      const pass = decoded.slice(sep + 1);
      if (compare(user, configuredUser) && compare(pass, configuredPass)) {
        next();
        return;
      }
    }
  } else if (header.startsWith('Bearer ')) {
    if (compare(header.slice(7), configuredPass)) {
      next();
      return;
    }
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="Bull Board"');
  res.status(401).end('Authentication required');
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minute
        limit: 100, // 100 requests per minute
      },
    ]),
    PrismaModule,
    CacheModule,
    HealthModule,
    CloudinaryModule,
    EmailModule,
    AuthModule,
    BullModule.forRoot({
      // Let BullMQ manage its own connections and blocking worker retry policy.
      connection: { url: redisUrl },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { age: 24 * 3600, count: 1000 },
        removeOnFail: { age: 7 * 24 * 3600, count: 500 },
      },
    }),
    BullModule.registerQueue({
      name: 'notifications',
    }),
    BullBoardModule.forRoot({
      route: '/admin/queues',
      adapter: ExpressAdapter,
      middleware: bullBoardAuthMiddleware,
    }),
    BullBoardModule.forFeature({
      name: 'notifications',
      adapter: BullMQAdapter,
    }),
  ],
  controllers: [WebhookController, WhatsappController, ChatController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    CategoryService,
    SearchBloomService,
    ProductService,
    CartService,
    OrderService,
    PaymentService,
    FulfillmentService,
    UserService,
    CustomerService,
    BannerService,
    OtpService,
    ReviewService,
    WhatsappService,
    WhatsappWebService,
    ChatbotService,
    InvoiceService,
    DeliveryAssignmentService,
    AiService,
    RetargetingService,
    NotificationQueueService,
    NotificationProcessor,
    AbandonedCartCron,
    IdempotencyService,
    MembershipService,
  ],
})
export class AppModule {}
