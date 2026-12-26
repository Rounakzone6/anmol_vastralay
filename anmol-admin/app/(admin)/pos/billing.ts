export type DiscountType = 'PERCENT' | 'FLAT';
type Line = { price: number; quantity: number };
const round = (value: number) => Math.round(value * 100) / 100;

export function billTotals(
  cart: Line[],
  type: DiscountType,
  value: number,
  taxRate: number,
) {
  const subtotal = cart.reduce(
    (sum, line) => sum + line.price * line.quantity,
    0,
  );
  const discountAmount =
    type === 'PERCENT' ? round((subtotal * value) / 100) : value;
  const taxAmount = round(
    (Math.max(0, subtotal - discountAmount) * taxRate) / 100,
  );
  const grandTotal = round(Math.max(0, subtotal - discountAmount) + taxAmount);
  const limit = round((subtotal * 25) / 100);
  const discountError =
    !Number.isFinite(value) ||
    value < 0 ||
    discountAmount > limit ||
    (type === 'FLAT' && round(value) !== value);
  return {
    subtotal,
    discountAmount,
    taxAmount,
    grandTotal,
    limit,
    discountError,
  };
}

export function tenderError(
  method: string,
  total: number,
  cash: number,
  splitCash: number,
  splitUpi: number,
) {
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && round(n) === n;
  if (method === 'CASH' && (!valid(cash) || cash < total))
    return 'Enter enough cash to cover the bill.';
  if (
    method === 'SPLIT' &&
    (!valid(splitCash) ||
      !valid(splitUpi) ||
      round(splitCash + splitUpi) !== total)
  )
    return 'Cash and UPI must add up to the total.';
  return '';
}
