type CartLine = {
  product: { isActive: boolean };
  variant: { stockQty: number } | null;
  variantId: string | null;
  requiresVariant: boolean;
  quantity: number;
};

// Match the order service's availability checks before starting checkout.
export function cartIssue(item: CartLine): string | null {
  if (!item.product.isActive) return 'This product is no longer available. Remove it to continue.';
  if (!item.variant && (item.requiresVariant || item.variantId)) {
    return 'This option is unavailable. Remove it and choose another option.';
  }
  if (item.variant && item.variant.stockQty < item.quantity) {
    return item.variant.stockQty > 0
      ? `Only ${item.variant.stockQty} left. Reduce the quantity to continue.`
      : 'Out of stock. Remove this item to continue.';
  }
  return null;
}
