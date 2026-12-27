import { router, staffProcedure } from '@backend/config/trpc.config';
import { PrismaClient } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { redis } from '@backend/config/redis.config';

export const dashboardRouter = router({
  getUpdates: staffProcedure
    .input(
      z
        .object({
          filter: z
            .enum(['TODAY', 'YESTERDAY', 'LAST_WEEK', 'ALL_TIME'])
            .optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const prisma = ctx.prisma;

      let dateFilter: Date | undefined;
      let endDateFilter: Date | undefined;

      if (input?.filter === 'TODAY') {
        dateFilter = new Date();
        dateFilter.setHours(0, 0, 0, 0);
      } else if (input?.filter === 'YESTERDAY') {
        dateFilter = new Date();
        dateFilter.setDate(dateFilter.getDate() - 1);
        dateFilter.setHours(0, 0, 0, 0);
        endDateFilter = new Date();
        endDateFilter.setHours(0, 0, 0, 0);
      } else if (input?.filter === 'LAST_WEEK' || !input?.filter) {
        dateFilter = new Date();
        dateFilter.setDate(dateFilter.getDate() - 7);
      } // ALL_TIME leaves dateFilter as undefined

      const dateCondition = dateFilter
        ? { gte: dateFilter, ...(endDateFilter ? { lt: endDateFilter } : {}) }
        : undefined;

      // Fetch out of stock variants
      const outOfStock = await prisma.productVariant.findMany({
        where: { stockQty: { lte: 0 }, product: { isActive: true } },
        include: { product: { select: { id: true, name: true, slug: true } } },
        take: 20,
      });

      // Fetch categories with low total inventory
      const categoriesWithProducts = await prisma.category.findMany({
        include: {
          products: {
            where: { isActive: true },
            include: { variants: true },
          },
        },
      });

      const lowStockCategories = categoriesWithProducts
        .map((category) => {
          let totalStock = 0;
          category.products.forEach((p) => {
            p.variants.forEach((v) => (totalStock += v.stockQty));
          });
          return { ...category, totalStock };
        })
        .filter((category) => category.totalStock <= 15);

      // Fetch recent orders
      const recentOrders = await prisma.order.findMany({
        where: dateCondition ? { createdAt: dateCondition } : undefined,
        include: { user: { select: { name: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      // Fetch new users (explicit select so password hashes are never loaded)
      const newUsers = await prisma.user.findMany({
        where: dateCondition ? { createdAt: dateCondition } : undefined,
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      // Fetch delivery staff status (Treating as staff attendance)
      const deliveryStaff = await prisma.deliveryPerson.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 20,
      });

      const updates = [
        ...outOfStock.map((item) => ({
          id: `stock-${item.id}`,
          type: 'STOCK',
          title: 'Out of Stock Alert',
          message: `${item.product.name} ${item.color ? '(' + item.color + ')' : ''} is out of stock.`,
          date: item.updatedAt,
          link: `/products/${item.product.id}`,
        })),
        ...lowStockCategories.map((category) => ({
          id: `cat-stock-${category.id}`,
          type: 'STOCK',
          title: 'Category Inventory Low',
          message: `The "${category.name}" category only has ${category.totalStock} item(s) left in stock. Consider adding more products!`,
          date: new Date(), // Always show at top as active critical alert
          link: `/categories`,
        })),
        ...recentOrders.map((order) => ({
          id: `order-${order.id}`,
          type: 'ORDER',
          title: 'New Order Received',
          message: `Order #${order.id.slice(-6)} placed by ${order.user.name || order.user.phone || 'Customer'} for ₹${order.totalAmount.toString()}.`,
          date: order.createdAt,
          link: `/orders?highlight=${order.id}`,
        })),
        ...newUsers.map((user) => ({
          id: `user-${user.id}`,
          type: 'USER',
          title: 'New User Registered',
          message: `${user.name || user.phone || user.email} just signed up.`,
          date: user.createdAt,
          link: `/customers?highlight=${user.id}`,
        })),
        ...deliveryStaff.map((staff) => ({
          id: `staff-${staff.id}`,
          type: 'STAFF',
          title: 'Staff Status Update',
          message: `${staff.name} is currently ${staff.status}.`,
          date: staff.updatedAt,
          link: `/delivery-persons`,
        })),
      ];

      // Filter updates to match the selected date range
      const filteredUpdates = updates.filter((update) => {
        if (!dateFilter) return true;
        const updateDate = update.date.getTime();
        const start = dateFilter.getTime();
        const end = endDateFilter ? endDateFilter.getTime() : Infinity;
        return updateDate >= start && updateDate < end;
      });

      // Sort by most recent first
      return filteredUpdates.sort(
        (a, b) => b.date.getTime() - a.date.getTime(),
      );
    }),

  getCategoryInventory: staffProcedure.query(async ({ ctx }) => {
    const prisma = ctx.prisma;
    return prisma.$queryRaw<{ name: string; stock: number }[]>`
      SELECT c.name, SUM(v."stockQty")::float8 AS stock
      FROM "Category" c JOIN "Product" p ON p."categoryId" = c.id
      JOIN "ProductVariant" v ON v."productId" = p.id
      WHERE p."isActive" = true
      GROUP BY c.id, c.name HAVING SUM(v."stockQty") > 0
      ORDER BY stock DESC, c.name`;
  }),

  getStats: staffProcedure.query(async ({ ctx }) => {
    const prisma = ctx.prisma;
    const [categoriesCount, activeProducts, lowStockVariants, customersCount] =
      await Promise.all([
        prisma.category.count(),
        prisma.product.count({ where: { isActive: true } }),
        prisma.productVariant.count({ where: { stockQty: { lte: 5 } } }),
        prisma.user.count({ where: { role: 'CUSTOMER' } }),
      ]);

    return {
      categoriesCount,
      activeProducts,
      lowStock: lowStockVariants,
      customersCount,
    };
  }),

  generateDemandForecast: staffProcedure.query(async ({ ctx }) => {
    try {
      const cacheKey = `dashboard:demand_forecast:${new Date().toISOString().split('T')[0]}`;
      const cachedForecast = await redis.get(cacheKey);

      if (cachedForecast) {
        try {
          const parsed: unknown = JSON.parse(cachedForecast);
          if (Array.isArray(parsed)) {
            return parsed;
          }
        } catch {
          // Corrupted cache entry (e.g., previously unserialized "[object Object]")
        }
        await redis.del(cacheKey).catch(() => {});
      }

      const prisma = ctx.prisma;

      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const recentOrders = await prisma.order.findMany({
        where: {
          createdAt: { gte: ninetyDaysAgo },
          status: { not: 'CANCELLED' },
        },
        include: {
          items: {
            include: {
              product: {
                include: {
                  category: true,
                },
              },
            },
          },
        },
      });

      const categorySales: Record<
        string,
        { totalSold: number; last30Days: number; prev60Days: number }
      > = {};

      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      recentOrders.forEach((order) => {
        const isRecent = order.createdAt >= thirtyDaysAgo;

        order.items.forEach((item) => {
          const catName = item.product.category?.name || 'Uncategorized';
          if (!categorySales[catName]) {
            categorySales[catName] = {
              totalSold: 0,
              last30Days: 0,
              prev60Days: 0,
            };
          }

          categorySales[catName].totalSold += item.quantity;
          if (isRecent) {
            categorySales[catName].last30Days += item.quantity;
          } else {
            categorySales[catName].prev60Days += item.quantity;
          }
        });
      });

      const formattedData = Object.entries(categorySales).map(
        ([category, stats]) => ({
          category,
          ...stats,
        }),
      );

      // Pass the data to the Gemini AI Service
      const aiForecast = await ctx.services.ai.generateDemandForecast(
        JSON.stringify(formattedData, null, 2),
      );

      // Cache the result for 24 hours as JSON
      await redis.set(cacheKey, JSON.stringify(aiForecast), 'EX', 86400);

      return aiForecast;
    } catch (error: unknown) {
      console.error('Error generating demand forecast:', error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to generate demand forecast',
      });
    }
  }),
});
