import { Injectable } from '@nestjs/common';
import { PrismaService } from '@backend/services/prisma.service';
import { CacheService } from '@backend/services/cache.service';
import { TRPCError } from '@trpc/server';
import { AddReviewInput, ListReviewsInput } from '@backend/models/review.model';

@Injectable()
export class ReviewService {
  constructor(
    private prisma: PrismaService,
    private cache: CacheService,
  ) {}

  async addReview(userId: string, input: AddReviewInput) {
    try {
      const primary = this.prisma.$primary();

      // Check if product exists and is active
      const product = await primary.product.findFirst({
        where: { id: input.productId, isActive: true },
        select: { id: true },
      });

      if (!product) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Product not found',
        });
      }

      const review = await primary.review.create({
        data: {
          productId: input.productId,
          userId,
          rating: input.rating,
          title: input.title,
          comment: input.comment,
          isVerifiedBuyer: false,
        },
      });

      await this.cache.delPattern('product:*');
      return { success: true, review };
    } catch (error: any) {
      if (error instanceof TRPCError) throw error;
      if (error?.code === 'P2002') {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'You have already reviewed this product',
        });
      }
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to add review',
        cause: error,
      });
    }
  }

  async listReviews(input: ListReviewsInput) {
    const limit = input.limit ?? 10;

    const items = await this.prisma.review.findMany({
      where: { productId: input.productId },
      take: limit + 1,
      cursor: input.cursor ? { id: input.cursor } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            profileImage: true,
          },
        },
      },
    });

    let nextCursor: typeof input.cursor | undefined = undefined;
    if (items.length > limit) {
      const nextItem = items.pop();
      nextCursor = nextItem!.id;
    }

    return {
      items,
      nextCursor,
    };
  }

  async getStats(productId: string) {
    const stats = await this.prisma.review.aggregate({
      where: { productId },
      _avg: { rating: true },
      _count: { id: true },
    });

    return {
      averageRating: stats._avg.rating || 0,
      totalCount: stats._count.id || 0,
    };
  }
}
