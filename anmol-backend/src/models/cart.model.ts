import { z } from 'zod';

const safeId = (label: string) =>
  z
    .string()
    .min(1)
    .max(100)
    .refine((v) => !v.includes('::'), `Invalid ${label}`);

export const AddToCartSchema = z.object({
  productId: safeId('productId'),
  variantId: safeId('variantId').optional(),
  quantity: z.number().int().positive().max(99).default(1),
});

export const UpdateCartQuantitySchema = z.object({
  cartItemId: z.string().min(1).max(210),
  quantity: z.number().int().min(0).max(99),
});

export const RemoveFromCartSchema = z.object({
  cartItemId: z.string().min(1).max(210),
});
