import { z } from 'zod';
import { isSafeHttpUrl } from '@backend/utils/safe-url';

const safeCategoryImageSchema = z
  .string()
  .url()
  .refine(isSafeHttpUrl, 'Only http/https URLs are allowed');

export const ListCategorySchema = z.object({
  includeInactive: z.boolean().optional(),
  search: z.string().max(120).optional(),
});

export const CategoryIdSchema = z.object({ id: z.string().min(1) });
export const CategorySlugSchema = z.object({ slug: z.string().min(1) });

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(140).optional(),
  description: z.string().max(5000).optional(),
  metaTitle: z.string().max(120).optional(),
  metaDescription: z.string().max(320).optional(),
  imageUrl: safeCategoryImageSchema.optional(),
});

export const UpdateCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  slug: z.string().trim().max(140).optional(),
  description: z.string().max(5000).nullable().optional(),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
  imageUrl: safeCategoryImageSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const DeleteCategorySchema = z.object({
  id: z.string().min(1),
  hard: z.boolean().optional(),
});

export const ReorderCategorySchema = z
  .array(
    z.object({
      id: z.string().min(1),
      sortOrder: z.number().int().min(0).max(100_000),
    }),
  )
  .max(500);

export const CreateSubcategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  categoryId: z.string().min(1),
  description: z.string().max(5000).optional(),
  metaTitle: z.string().max(120).optional(),
  metaDescription: z.string().max(320).optional(),
});

export const UpdateSubcategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().max(5000).nullable().optional(),
  metaTitle: z.string().max(120).nullable().optional(),
  metaDescription: z.string().max(320).nullable().optional(),
  isActive: z.boolean().optional(),
});
