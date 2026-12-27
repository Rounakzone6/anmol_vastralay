import { z } from 'zod';
import { isSafeLinkUrl } from '@backend/utils/safe-url';

export const BannerPlacementEnum = z.enum(['HERO', 'PROMO', 'CATEGORY']);

const safeBannerLinkSchema = z
  .string()
  .max(500)
  .refine(isSafeLinkUrl, 'Link URL must be a relative path or http/https URL')
  .optional()
  .or(z.literal(''));

export const CreateBannerSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(150),
  subtitle: z.string().max(300).optional().or(z.literal('')),
  buttonText: z.string().max(60).optional().or(z.literal('')),
  imageData: z.string().min(1, 'Image data is required').max(8_000_000), // Base64 string for upload
  placement: BannerPlacementEnum.default('HERO'),
  linkUrl: safeBannerLinkSchema,
  isActive: z.boolean().default(true),
});

export const UpdateBannerSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, 'Title is required').max(150).optional(),
  subtitle: z.string().max(300).optional().or(z.literal('')),
  buttonText: z.string().max(60).optional().or(z.literal('')),
  imageData: z.string().max(8_000_000).optional(), // Base64 string for updating image
  placement: BannerPlacementEnum.optional(),
  linkUrl: safeBannerLinkSchema,
  isActive: z.boolean().optional(),
});
