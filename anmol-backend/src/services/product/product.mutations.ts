import { PrismaService } from '@backend/services/prisma.service';
import { CloudinaryService } from '@backend/services/cloudinary.service';
import { badRequest, notFound } from '@backend/config/trpc.config';
import { redis } from '@backend/config/redis.config';
import { uniqueSlug } from '@backend/utils/slug';
import { ProductKind } from '@prisma/client';
import { z } from 'zod';
import {
  productBaseSchema,
  UpdateProductSchema,
  DeleteProductSchema,
  SetProductActiveSchema,
  UpsertVariantSchema,
  DeleteVariantSchema,
  AdjustStockSchema,
  UploadImageSchema,
  AddImageSchema,
  RemoveImageSchema,
  mapProduct,
  productInclude,
  variantSizeKey,
  variantInputSchema,
} from '@backend/models/product.model';
import {
  MAX_PRODUCT_IMAGES,
  validateProductImages,
} from '@backend/utils/product-images';
import { sanitizeProductHtml } from '@backend/utils/sanitize-html';

export class ProductMutations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private async invalidateCache(): Promise<void> {
    // The shared Redis client queues offline commands indefinitely.
    if (redis.status !== 'ready') return;
    try {
      for (const pattern of ['product:*', 'search:suggestions:*']) {
        const stream = redis.scanStream({ match: pattern, count: 100 });
        for await (const keys of stream as AsyncIterable<string[]>) {
          if (keys.length > 0) await redis.del(...keys);
        }
      }
    } catch (err) {
      console.error('Failed to invalidate product cache:', err);
    }
  }

  private validateProductVariants(
    kind: ProductKind,
    allowsExtraSaya: boolean,
    extraSayaPrice: number | null | undefined,
    variants: z.infer<typeof variantInputSchema>[] | undefined,
  ): void {
    const keys = new Set<string>();
    for (const variant of variants ?? []) {
      const key = JSON.stringify([
        variant.color,
        variantSizeKey(kind, variant.size),
      ]);
      if (keys.has(key)) badRequest('Duplicate colour and size.');
      keys.add(key);
    }
    if (kind === ProductKind.SAREE) {
      if (variants?.some((v) => v.size != null)) {
        badRequest('Saree variants use color only — do not set size');
      }
      if (allowsExtraSaya && extraSayaPrice == null) {
        badRequest('Set extraSayaPrice when allowsExtraSaya is enabled');
      }
      return;
    }

    if (allowsExtraSaya) {
      badRequest('Extra saya is only available for saree products');
    }

    if (!variants?.length) {
      badRequest('Standard products need at least one variant (color + size)');
    }

    for (const v of variants) {
      if (!v.size) {
        badRequest('Each standard variant must include a size.');
      }
    }
  }

  async create(input: z.infer<typeof productBaseSchema>, userId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: input.categoryId },
    });
    if (!category) notFound('Category');

    if (input.subcategoryId) {
      const sub = await this.prisma.subcategory.findFirst({
        where: { id: input.subcategoryId, categoryId: input.categoryId },
        select: { id: true },
      });
      if (!sub) {
        badRequest('Selected subcategory does not belong to this category');
      }
    }

    const allowsExtraSaya =
      input.allowsExtraSaya ?? input.kind === ProductKind.SAREE;
    this.validateProductVariants(
      input.kind,
      allowsExtraSaya,
      input.extraSayaPrice,
      input.variants,
    );
    const imageUrls = validateProductImages(input.imageUrls, {
      required: true,
    });

    const slug =
      input.slug?.trim() ||
      (await uniqueSlug(input.name, async (s) => {
        const row = await this.prisma.product.findUnique({
          where: { slug: s },
        });
        return Boolean(row);
      }));

    let authorId: string | null = null;
    if (userId) {
      const validUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      authorId = validUser?.id ?? null;
    }

    const product = await this.prisma.product.create({
      data: {
        name: input.name,
        slug,
        brand: input.brand,
        categoryId: input.categoryId,
        subcategoryId: input.subcategoryId || null,
        description: sanitizeProductHtml(input.description),
        metaTitle: input.metaTitle,
        metaDescription: input.metaDescription,

        kind: input.kind,
        netPrice: input.netPrice,
        discountPercent: input.discountPercent,
        allowsExtraSaya,
        extraSayaPrice:
          allowsExtraSaya && input.extraSayaPrice != null
            ? input.extraSayaPrice
            : null,
        variants: input.variants?.length
          ? {
              create: input.variants.map((v) => ({
                color: v.color,
                size: input.kind === ProductKind.STANDARD ? v.size : null,
                sizeKey: variantSizeKey(input.kind, v.size),
                stockQty: v.stockQty,
                sku: v.sku,
              })),
            }
          : undefined,
        createdById: authorId,
        updatedById: authorId,
        images: {
          create: imageUrls.map((img, i) => ({
            url: img.url,
            publicId: img.publicId,
            altText: img.altText,
            sortOrder: img.sortOrder ?? i,
          })),
        },
      },
      include: productInclude,
    });

    await this.invalidateCache();
    return mapProduct(product);
  }

  async update(input: z.infer<typeof UpdateProductSchema>, userId: string) {
    const existing = await this.prisma.product.findUnique({
      where: { id: input.id },
      include: { variants: true, images: true },
    });
    if (!existing) notFound('Product');

    const imageUrls =
      input.imageUrls !== undefined
        ? validateProductImages(input.imageUrls, {
            required: existing.images.length === 0,
          })
        : undefined;

    const kind = input.kind ?? existing.kind;
    const allowsExtraSaya = input.allowsExtraSaya ?? existing.allowsExtraSaya;
    const extraSayaPrice =
      input.extraSayaPrice !== undefined
        ? input.extraSayaPrice
        : existing.extraSayaPrice != null
          ? Number(existing.extraSayaPrice)
          : null;

    if (input.variants) {
      this.validateProductVariants(
        kind,
        allowsExtraSaya,
        extraSayaPrice,
        input.variants,
      );
    } else if (
      kind === ProductKind.SAREE &&
      allowsExtraSaya &&
      extraSayaPrice == null
    ) {
      badRequest('Set extraSayaPrice when allowsExtraSaya is enabled');
    } else if (kind === ProductKind.STANDARD && allowsExtraSaya) {
      badRequest('Extra saya is only available for saree products');
    }

    const targetCategoryId = input.categoryId ?? existing.categoryId;
    if (input.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: input.categoryId },
      });
      if (!category) notFound('Category');
    }
    const targetSubcategoryId =
      input.subcategoryId !== undefined
        ? input.subcategoryId
        : existing.subcategoryId;
    if (targetSubcategoryId) {
      const sub = await this.prisma.subcategory.findFirst({
        where: { id: targetSubcategoryId, categoryId: targetCategoryId },
        select: { id: true },
      });
      if (!sub) {
        badRequest('Selected subcategory does not belong to this category');
      }
    }

    const slug = input.slug;
    if (slug) {
      const clash = await this.prisma.product.findFirst({
        where: { slug, NOT: { id: input.id } },
      });
      if (clash) badRequest('Slug already in use');
    }

    let updaterId: string | null = null;
    if (userId) {
      const validUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      updaterId = validUser?.id ?? null;
    }

    const obsoleteImages = await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: input.id },
        data: {
          name: input.name,
          slug,
          brand: input.brand,
          categoryId: input.categoryId,
          subcategoryId:
            input.subcategoryId !== undefined ? input.subcategoryId : undefined,
          description:
            input.description !== undefined
              ? sanitizeProductHtml(input.description)
              : undefined,
          metaTitle: input.metaTitle,
          metaDescription: input.metaDescription,

          kind: input.kind,
          netPrice: input.netPrice,
          discountPercent: input.discountPercent,
          allowsExtraSaya,
          extraSayaPrice:
            allowsExtraSaya && extraSayaPrice != null ? extraSayaPrice : null,
          updatedById: updaterId,
        },
      });

      if (input.variants) {
        // Keep IDs and barcodes stable for existing cart lines and historical orders.
        const current = await tx.productVariant.findMany({
          where: { productId: input.id },
        });
        const stockChanged =
          'Inventory changed. Reload the product before saving stock.';
        if (input.expectedVariants) {
          const expected = new Map(
            input.expectedVariants.map((v) => [v.id, v.stockQty]),
          );
          if (
            expected.size !== current.length ||
            current.some((v) => expected.get(v.id) !== v.stockQty)
          )
            badRequest(stockChanged);
        }
        const remaining = new Map(
          current.map((v) => [JSON.stringify([v.color, v.sizeKey]), v]),
        );
        for (const v of input.variants) {
          const sizeKey = variantSizeKey(kind, v.size);
          const key = JSON.stringify([v.color, sizeKey]);
          const old = remaining.get(key);
          if (!old) {
            await tx.productVariant.create({
              data: {
                ...v,
                productId: input.id,
                sizeKey,
                size: v.size ?? null,
              },
            });
            continue;
          }
          remaining.delete(key);
          if (
            old.stockQty === v.stockQty &&
            (v.sku === undefined || old.sku === v.sku)
          )
            continue;
          const changed = await tx.productVariant.updateMany({
            where: { id: old.id, stockQty: old.stockQty },
            data: { stockQty: v.stockQty, sku: v.sku },
          });
          if (changed.count !== 1) badRequest(stockChanged);
        }
        for (const v of remaining.values()) {
          const removed = await tx.productVariant.deleteMany({
            where: {
              id: v.id,
              stockQty: v.stockQty,
              cartItems: { none: {} },
              orderItems: { none: {} },
            },
          });
          if (!removed.count)
            badRequest(
              'A variant changed or is in use. Reload or set its stock to zero.',
            );
        }
      }

      if (imageUrls !== undefined) {
        const oldImages = await tx.productImage.findMany({
          where: { productId: input.id },
        });
        const retained = new Map(
          oldImages.map((img) => [img.url, img.publicId]),
        );
        await tx.productImage.deleteMany({ where: { productId: input.id } });
        if (imageUrls.length > 0) {
          await tx.productImage.createMany({
            data: imageUrls.map((img, i) => ({
              productId: input.id,
              url: img.url,
              publicId: retained.get(img.url) ?? img.publicId,
              altText: img.altText,
              sortOrder: img.sortOrder ?? i,
            })),
          });
        }
        return oldImages.filter(
          (old) =>
            !imageUrls.some(
              (img) =>
                old.url === img.url ||
                (Boolean(old.publicId) && old.publicId === img.publicId),
            ),
        );
      }
      return [];
    });

    await this.cleanupUnusedImages(obsoleteImages);
    const product = await this.prisma.$primary().product.findUnique({
      where: { id: input.id },
      include: productInclude,
    });
    await this.invalidateCache();
    return mapProduct(product!);
  }

  private async cleanupUnusedImages(images: { publicId: string | null }[]) {
    for (const { publicId } of images) {
      if (!publicId) continue;
      try {
        const used = await this.prisma.$primary().productImage.findFirst({
          where: { publicId },
          select: { id: true },
        });
        if (!used) await this.cloudinary.deleteImage(publicId);
      } catch {
        // A cleanup failure must not turn a committed edit into a failed request.
      }
    }
  }

  async delete(input: z.infer<typeof DeleteProductSchema>) {
    const existing = await this.prisma.product.findUnique({
      where: { id: input.id },
      include: { images: true },
    });
    if (!existing) notFound('Product');

    if (input.hard) {
      try {
        await this.prisma.product.delete({ where: { id: input.id } });
      } catch (err: any) {
        if (err?.code === 'P2003') {
          badRequest(
            'Cannot permanently delete a product referenced by orders. Hide it instead.',
          );
        }
        throw err;
      }
      await this.cleanupUnusedImages(existing.images);
      await this.invalidateCache();
      return { success: true };
    }

    await this.prisma.product.update({
      where: { id: input.id },
      data: { isActive: false },
    });
    await this.invalidateCache();
    return { success: true };
  }

  async setActive(input: z.infer<typeof SetProductActiveSchema>) {
    const existing = await this.prisma.product.findUnique({
      where: { id: input.id },
    });
    if (!existing) notFound('Product');
    const updated = await this.prisma.product.update({
      where: { id: input.id },
      data: { isActive: input.isActive },
    });
    await this.invalidateCache();
    return updated;
  }

  async upsertVariant(input: z.infer<typeof UpsertVariantSchema>) {
    const product = await this.prisma.product.findUnique({
      where: { id: input.productId },
    });
    if (!product) notFound('Product');

    if (product.kind === ProductKind.SAREE && input.size) {
      badRequest('Saree variants cannot have a size');
    }
    if (product.kind === ProductKind.STANDARD && !input.size) {
      badRequest('Standard variants require a size');
    }

    const sizeKey = variantSizeKey(product.kind, input.size);

    if (input.variantId) {
      const updated = await this.prisma.productVariant.update({
        where: { id: input.variantId, productId: input.productId },
        data: {
          color: input.color,
          size: input.size ?? null,
          sizeKey,
          stockQty: input.stockQty,
          sku: input.sku,
        },
      });
      await this.invalidateCache();
      return updated;
    }

    const created = await this.prisma.productVariant.create({
      data: {
        productId: input.productId,
        color: input.color,
        size: input.size ?? null,
        sizeKey,
        stockQty: input.stockQty,
        sku: input.sku,
      },
    });
    await this.invalidateCache();
    return created;
  }

  async deleteVariant(input: z.infer<typeof DeleteVariantSchema>) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: input.variantId },
    });
    if (!variant) notFound('Variant');
    const removed = await this.prisma.productVariant.deleteMany({
      where: {
        id: input.variantId,
        orderItems: { none: {} },
        cartItems: { none: {} },
      },
    });
    if (!removed.count)
      badRequest('This variant is in use. Set its stock to zero instead.');
    await this.invalidateCache();
    return { success: true };
  }

  async adjustStock(input: z.infer<typeof AdjustStockSchema>) {
    const updated = await this.prisma.productVariant.updateManyAndReturn({
      where: {
        id: input.variantId,
        stockQty: { gte: Math.max(0, -input.delta) },
      },
      data: { stockQty: { increment: input.delta } },
    });
    if (!updated.length)
      badRequest('Variant unavailable or insufficient stock.');
    await this.invalidateCache();
    return updated[0];
  }

  async uploadImage(input: z.infer<typeof UploadImageSchema>) {
    return this.cloudinary.uploadImage(input.dataUri, input.folder);
  }

  async addImage(input: z.infer<typeof AddImageSchema>) {
    const image = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Product" WHERE id = ${input.productId} FOR UPDATE`;
      if (!rows.length) notFound('Product');

      const count = await tx.productImage.count({
        where: { productId: input.productId },
      });
      if (count >= MAX_PRODUCT_IMAGES) {
        badRequest(`Maximum ${MAX_PRODUCT_IMAGES} images per product`);
      }

      return tx.productImage.create({
        data: {
          productId: input.productId,
          url: input.url,
          publicId: input.publicId,
          altText: input.altText,
          sortOrder: input.sortOrder ?? count,
        },
      });
    });
    await this.invalidateCache();
    return image;
  }

  async removeImage(input: z.infer<typeof RemoveImageSchema>) {
    const image = await this.prisma.productImage.findUnique({
      where: { id: input.imageId },
    });
    if (!image) notFound('Image');

    await this.prisma.productImage.delete({ where: { id: input.imageId } });
    if (input.deleteFromCloudinary) await this.cleanupUnusedImages([image]);
    await this.invalidateCache();
    return { success: true };
  }
}
