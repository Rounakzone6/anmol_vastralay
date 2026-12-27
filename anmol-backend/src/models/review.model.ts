import { z } from 'zod';

export const AddReviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(150).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const ListReviewsSchema = z.object({
  productId: z.string().min(1),
  limit: z.number().int().min(1).max(100).optional().default(10),
  cursor: z.string().optional(),
});

export type AddReviewInput = z.infer<typeof AddReviewSchema>;
export type ListReviewsInput = z.infer<typeof ListReviewsSchema>;
