import { Prisma } from '@prisma/client';

type Numeric = Prisma.Decimal | number | string;

function toNumber(value: Numeric): number {
  return typeof value === 'number' ? value : Number(value);
}

export function computeSellingPrice(
  netPrice: Numeric,
  discountPercent?: Numeric | null,
): number {
  const paise = Math.round(toNumber(netPrice) * 100);
  const basisPoints = Math.round(toNumber(discountPercent ?? 0) * 100);
  return Math.round((paise * (10000 - basisPoints)) / 10000) / 100;
}

export function withProductPricing<
  T extends { netPrice: Numeric; discountPercent: Numeric },
>(product: T) {
  const netPrice = toNumber(product.netPrice);
  const discountPercent = toNumber(product.discountPercent);
  const sellingPrice = computeSellingPrice(netPrice, discountPercent);

  return {
    ...product,
    netPrice,
    discountPercent,
    sellingPrice,
  };
}
