import { Controller, Post, Req, Res, Headers, Logger } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import * as crypto from 'crypto';
import { Webhook } from 'standardwebhooks';
import { PaymentService } from '@backend/services/payment.service';

@Controller('api/webhooks')
export class WebhookController {
  private readonly logger = new Logger(WebhookController.name);

  constructor(private readonly payments: PaymentService) {}

  @Post('razorpay')
  async handleRazorpayWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Res() res: Response,
    @Headers('x-razorpay-signature') signature: string,
  ) {
    try {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

      // Fail closed in production if secret is not configured
      if (!secret) {
        if (process.env.NODE_ENV === 'production') {
          this.logger.error(
            'CRITICAL: RAZORPAY_WEBHOOK_SECRET is not configured in production. Rejecting webhook.',
          );
          return res.status(500).send('Webhook secret not configured');
        }
        this.logger.warn(
          'RAZORPAY_WEBHOOK_SECRET is not configured in dev mode',
        );
        return res.status(200).send('OK');
      }

      if (!req.rawBody) {
        this.logger.error(
          'rawBody is missing. Ensure NestFactory is configured with { rawBody: true }',
        );
        return res.status(400).send('Bad Request');
      }

      if (!signature) {
        this.logger.error('Missing razorpay signature header');
        return res.status(400).send('Missing signature');
      }

      // Verify cryptographic signature using constant-time comparison
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(req.rawBody)
        .digest('hex');

      const expectedBuf = Buffer.from(expectedSignature, 'utf8');
      const receivedBuf = Buffer.from(signature, 'utf8');
      if (
        expectedBuf.length !== receivedBuf.length ||
        !crypto.timingSafeEqual(expectedBuf, receivedBuf)
      ) {
        this.logger.error('Invalid webhook signature');
        return res.status(400).send('Invalid signature');
      }

      const payload = req.body;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).send('Invalid payload');
      }
      const event = payload.event;
      const entity = payload.payload?.payment?.entity;
      if (event === 'payment.captured' || event === 'order.paid') {
        if (entity) {
          await this.payments.capture(
            entity.order_id,
            entity.id,
            Number(entity.amount),
            entity.currency,
          );
        } else if (event === 'payment.captured') {
          return res.status(400).send('Missing capture');
        }
      } else if (event === 'payment.failed' && entity?.order_id) {
        await this.payments.recordFailure(entity.order_id);
      }
      // Authorization alone never dispatches goods. An order-only event awaits payment.captured.
      return res.status(200).send('OK');
    } catch (error: any) {
      this.logger.error(`Webhook error: ${error.message}`);
      return res.status(500).send('Internal Server Error');
    }
  }

  @Post('resend')
  async handleResendWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Res() res: Response,
  ) {
    try {
      const signingSecret = process.env.RESEND_SIGNING_SECRET;
      if (!signingSecret) {
        if (process.env.NODE_ENV === 'production') {
          this.logger.error(
            'CRITICAL: RESEND_SIGNING_SECRET is not configured in production. Rejecting webhook.',
          );
          return res.status(500).json({ error: 'Webhook secret not configured' });
        }
        this.logger.warn(
          'RESEND_SIGNING_SECRET is not configured in dev mode. Webhook skipped.',
        );
        return res.status(200).json({ received: true });
      }

      const rawBody = req.rawBody?.toString('utf8');
      if (!rawBody) {
        this.logger.error('Resend webhook: rawBody is missing');
        return res.status(400).send('Missing raw body');
      }

      const svixId = (req.headers['svix-id'] ||
        req.headers['webhook-id']) as string;
      const svixTimestamp = (req.headers['svix-timestamp'] ||
        req.headers['webhook-timestamp']) as string;
      const svixSignature = (req.headers['svix-signature'] ||
        req.headers['webhook-signature']) as string;

      if (!svixId || !svixTimestamp || !svixSignature) {
        this.logger.error('Resend webhook: missing svix signature headers');
        return res.status(400).send('Missing webhook headers');
      }

      const wh = new Webhook(signingSecret);
      const payload = wh.verify(rawBody, {
        'webhook-id': svixId,
        'webhook-timestamp': svixTimestamp,
        'webhook-signature': svixSignature,
      }) as {
        type: string;
        created_at: string;
        data: {
          email_id?: string;
          from?: string;
          to?: string[];
          subject?: string;
          bounce?: { message?: string };
        };
      };

      this.logger.log(`✓ Resend webhook verified: event=${payload.type}`);

      switch (payload.type) {
        case 'email.sent':
          this.logger.log(
            `Resend email sent: id=${payload.data?.email_id} to=${payload.data?.to?.join(', ')}`,
          );
          break;
        case 'email.delivered':
          this.logger.log(
            `Resend email delivered: id=${payload.data?.email_id} to=${payload.data?.to?.join(', ')}`,
          );
          break;
        case 'email.bounced':
          this.logger.warn(
            `Resend email BOUNCED: to=${payload.data?.to?.join(', ')} reason=${payload.data?.bounce?.message || 'unknown'}`,
          );
          break;
        case 'email.complained':
          this.logger.warn(
            `Resend email marked as SPAM complaint: to=${payload.data?.to?.join(', ')}`,
          );
          break;
        default:
          this.logger.log(`Resend event: ${payload.type}`);
      }

      return res.status(200).json({ received: true });
    } catch (error: any) {
      this.logger.error(`Resend webhook verification failed: ${error.message}`);
      return res.status(400).json({ error: 'Webhook verification failed' });
    }
  }
}
