import { Prisma, ProductVariant, ProductKind } from '@prisma/client';
import { z } from 'zod';
import { withProductPricing } from '@backend/utils/pricing';

import { isSafeHttpUrl } from '@backend/utils/safe-url';

const safeHttpUrlSchema = z
  .string()
  .url()
  .refine(isSafeHttpUrl, 'Only http/https URLs are allowed');

const ALLOWED_UPLOAD_FOLDERS = new Set([
  'anmol/products',
  'anmol/categories',
  'anmol/banners',
  'anmol/profiles',
]);

export const variantInputSchema = z.object({
  color: z.string().trim().min(1).max(60),
  size: z.string().trim().max(40).optional(),
  stockQty: z.number().int().min(0).max(1_000_000).default(0),
  sku: z.string().trim().max(80).optional(),
});

export const productBaseSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().max(220).optional(),
  brand: z.string().trim().max(100).optional(),
  categoryId: z.string().min(1),
  subcategoryId: z.string().min(1).optional().nullable(),

  description: z.string().max(20_000).optional().nullable(),
  metaTitle: z.string().max(120).optional().nullable(),
  metaDescription: z.string().max(320).optional().nullable(),
  kind: z.nativeEnum(ProductKind),
  netPrice: z.number().finite().positive().max(10_000_000),
  discountPercent: z.number().finite().min(0).max(99.99).default(0),
  allowsExtraSaya: z.boolean().optional(),
  extraSayaPrice: z.number().finite().positive().max(1_000_000).optional(),
  variants: z.array(variantInputSchema).max(200).optional(),
  imageUrls: z
    .array(
      z.object({
        url: safeHttpUrlSchema,
        publicId: z.string().max(255).optional(),
        altText: z.string().max(200).optional().nullable(),
        sortOrder: z.number().int().min(0).max(100).optional(),
      }),
    )
    .max(10)
    .optional(),
});

export const ListProductSchema = z.object({
  categoryId: z.string().optional(),
  categorySlug: z.string().optional(),
  subcategoryId: z.string().optional(),

  kind: z.nativeEnum(ProductKind).optional(),
  search: z.string().max(120).optional(),
  includeInactive: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  cursor: z.number().int().min(1).nullish(),
});

export const ProductIdSchema = z.object({ id: z.string() });
export const ProductSlugSchema = z.object({ slug: z.string() });

export const UpdateProductSchema = productBaseSchema
  .partial()
  .extend({
    id: z.string(),
    expectedVariants: z
      .array(
        z.object({
          id: z.string(),
          stockQty: z.number().int().nonnegative(),
        }),
      )
      .optional(),
  })
  .required({ id: true });

export const DeleteProductSchema = z.object({
  id: z.string(),
  hard: z.boolean().optional(),
});
export const SetProductActiveSchema = z.object({
  id: z.string(),
  isActive: z.boolean(),
});

export const UpsertVariantSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional(),
  color: z.string().trim().min(1).max(60),
  size: z.string().trim().max(40).optional(),
  stockQty: z.number().int().min(0).max(1_000_000),
  sku: z.string().trim().max(80).optional(),
});

export const DeleteVariantSchema = z.object({ variantId: z.string().min(1) });
export const AdjustStockSchema = z.object({
  variantId: z.string().min(1),
  delta: z.number().int().min(-100_000).max(100_000),
});

export const UploadImageSchema = z.object({
  dataUri: z.string().min(10).max(8_000_000),
  folder: z
    .string()
    .refine((f) => ALLOWED_UPLOAD_FOLDERS.has(f), 'Invalid upload folder')
    .optional(),
});

export const AddImageSchema = z.object({
  productId: z.string().min(1),
  url: safeHttpUrlSchema,
  publicId: z.string().max(255).optional(),
  altText: z.string().max(200).optional().nullable(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export const RemoveImageSchema = z.object({
  imageId: z.string(),
  deleteFromCloudinary: z.boolean().optional(),
});

export const productPublicSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  metaTitle: true,
  metaDescription: true,
  brand: true,
  kind: true,
  netPrice: true,
  discountPercent: true,
  allowsExtraSaya: true,
  extraSayaPrice: true,
  createdAt: true,
  updatedAt: true,
  images: {
    select: { url: true, altText: true, sortOrder: true },
    orderBy: { sortOrder: 'asc' as const },
  },
  variants: {
    select: { id: true, color: true, size: true, stockQty: true },
  },
  category: { select: { id: true, name: true, slug: true } },
  subcategory: { select: { id: true, name: true, slug: true } },

  reviews: { select: { rating: true } },
  categoryId: true,
  subcategoryId: true,

  isActive: true,
} satisfies Prisma.ProductSelect;

type ProductWithRelations = Prisma.ProductGetPayload<{
  select: typeof productPublicSelect;
}>;

function mapVariant(
  variant: Pick<ProductVariant, 'id' | 'color' | 'size' | 'stockQty'>,
) {
  return {
    ...variant,
    stockQty: variant.stockQty,
  };
}

export function mapProduct(product: ProductWithRelations) {
  const priced = withProductPricing(product);
  const extraSayaPrice =
    product.extraSayaPrice != null ? Number(product.extraSayaPrice) : null;

  const reviews = product.reviews || [];
  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0
      ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount
      : 0;

  return {
    ...priced,
    extraSayaPrice,
    allowsExtraSaya: product.allowsExtraSaya,
    description: product.description,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    images: product.images.sort((a, b) => a.sortOrder - b.sortOrder),
    variants: product.variants.map(mapVariant),
    category: product.category,
    subcategory: product.subcategory,
    createdAt: (product as any).createdAt,
    updatedAt: (product as any).updatedAt,
    averageRating,
    reviewCount,
  };
}

export function variantSizeKey(
  kind: 'SAREE' | 'STANDARD',
  size?: string | null,
): string {
  if (kind === 'SAREE') return '';
  return size ?? '';
}

export const productInclude = {
  images: true,
  variants: true,
  category: { select: { id: true, name: true, slug: true } },
  subcategory: { select: { id: true, name: true, slug: true } },

  reviews: { select: { rating: true } },
  createdBy: { select: { id: true, name: true, role: true } },
  updatedBy: { select: { id: true, name: true, role: true } },
} satisfies Prisma.ProductInclude;
