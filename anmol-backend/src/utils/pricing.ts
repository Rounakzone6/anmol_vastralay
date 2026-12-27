import { Prisma } from '@prisma/client';

type Numeric = Prisma.Decimal | number | string;

function toNumber(value: Numeric): number {
  return typeof value === 'number' ? value : Number(value);
}

export function computeSellingPrice(
  netPrice: Numeric,
  discountPercent?: Numeric | null,
): number {
  const priceDec = new Prisma.Decimal(netPrice);
  const rawDiscount = new Prisma.Decimal(discountPercent ?? 0);
  const clampedDiscount = Prisma.Decimal.min(
    100,
    Prisma.Decimal.max(0, rawDiscount),
  );
  const paise = priceDec.mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  const basisPoints = clampedDiscount
    .mul(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  return paise
    .mul(new Prisma.Decimal(10000).sub(basisPoints))
    .div(10000)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .div(100)
    .toNumber();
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
