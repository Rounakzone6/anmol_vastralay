import {
  router,
  staffProcedure,
  publicProcedure,
} from '@backend/config/trpc.config';
import {
  ListCategorySchema,
  CategoryIdSchema,
  CategorySlugSchema,
  CreateCategorySchema,
  UpdateCategorySchema,
  DeleteCategorySchema,
  CreateSubcategorySchema,
  UpdateSubcategorySchema,
  ReorderCategorySchema,
} from '@backend/models/category.model';
import { z } from 'zod';

export const categoryRouter = router({
  list: publicProcedure
    .input(ListCategorySchema.optional())
    .query(async ({ ctx, input }) => {
      const staff = ctx.user?.role === 'ADMIN' || ctx.user?.role === 'STAFF';
      return ctx.services.category.list(
        staff ? input : { ...input, includeInactive: false },
      );
    }),

  getById: publicProcedure
    .input(CategoryIdSchema)
    .query(async ({ ctx, input }) => {
      const staff = ctx.user?.role === 'ADMIN' || ctx.user?.role === 'STAFF';
      return ctx.services.category.getById(input.id, staff);
    }),

  getBySlug: publicProcedure
    .input(CategorySlugSchema)
    .query(async ({ ctx, input }) => {
      return ctx.services.category.getBySlug(input.slug);
    }),

  create: staffProcedure
    .input(CreateCategorySchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.services.category.create(input, ctx.user.id);
    }),

  update: staffProcedure
    .input(UpdateCategorySchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.services.category.update(input, ctx.user.id);
    }),

  delete: staffProcedure
    .input(DeleteCategorySchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.services.category.delete(input);
    }),

  reorder: staffProcedure
    .input(ReorderCategorySchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.services.category.reorder(input);
    }),

  seedDefaults: staffProcedure.mutation(async ({ ctx }) => {
    return ctx.services.category.seedDefaults();
  }),

  createSubcategory: staffProcedure
    .input(CreateSubcategorySchema)
    .mutation(async ({ ctx, input }) =>
      ctx.services.category.createSubcategory(input),
    ),

  updateSubcategory: staffProcedure
    .input(UpdateSubcategorySchema)
    .mutation(async ({ ctx, input }) =>
      ctx.services.category.updateSubcategory(input),
    ),

  deleteSubcategory: staffProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) =>
      ctx.services.category.deleteSubcategory(input.id),
    ),

  generateAiDetails: staffProcedure
    .input(z.object({ name: z.string(), description: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Need to inject aiService via services, but wait, is it in ctx.services?
      // Let's check trpc.config.ts if AiService is exposed.
      // If not, we might need to add it or it might already be there (it is used in product.router.ts).
      return ctx.services.ai.generateCategoryDetails(input);
    }),
});
