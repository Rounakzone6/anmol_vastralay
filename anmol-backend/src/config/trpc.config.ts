import { initTRPC, TRPCError } from '@trpc/server';
import type { PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import type { AuthService, AuthUser } from '@backend/services/auth.service';
import type { CloudinaryService } from '@backend/services/cloudinary.service';
import type { CategoryService } from '@backend/services/category.service';
import type { ProductService } from '@backend/services/product.service';
import type { CartService } from '@backend/services/cart.service';
import type { OrderService } from '@backend/services/order.service';
import type { PaymentService } from '@backend/services/payment.service';
import type { UserService } from '@backend/services/user.service';
import type { CustomerService } from '@backend/services/customer.service';
import type { BannerService } from '@backend/services/banner.service';
import type { ReviewService } from '@backend/services/review.service';
import type { WhatsappWebService } from '@backend/services/whatsapp-web.service';
import type { AiService } from '@backend/services/ai.service';
import type { MembershipService } from '@backend/services/membership.service';

export interface TRPCContext {
  prisma: PrismaClient;
  cloudinary: CloudinaryService;
  auth: AuthService;
  user: AuthUser | null;
  req?: Request;
  services: {
    category: CategoryService;
    product: ProductService;
    cart: CartService;
    order: OrderService;
    payment: PaymentService;
    user: UserService;
    customer: CustomerService;
    banner: BannerService;
    review: ReviewService;
    whatsapp: WhatsappWebService;
    ai: AiService;
    membership: MembershipService;
  };
}

const t = initTRPC.context<TRPCContext>().create();

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Please sign in' });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const staffProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== 'STAFF' && ctx.user.role !== 'ADMIN') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Staff access required',
    });
  }
  return next({ ctx });
});

export const adminProcedure = staffProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== 'ADMIN') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Admin access required',
    });
  }
  return next({ ctx });
});

export function notFound(entity: string): never {
  throw new TRPCError({ code: 'NOT_FOUND', message: `${entity} not found` });
}

export function getPrimaryClient(db: PrismaClient): PrismaClient {
  const candidate = db as PrismaClient & { $primary?: () => PrismaClient };
  return typeof candidate.$primary === 'function' ? candidate.$primary() : db;
}

export function badRequest(message: string): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
}
