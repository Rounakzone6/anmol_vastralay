export function checkoutTotals(subtotal: number, discountPercent: number, deliveryCharge: number) {
  const subtotalPaise = Math.round(subtotal * 100);
  const discountPaise = Math.round(subtotalPaise * discountPercent / 100);
  const totalPaise = Math.max(0, subtotalPaise - discountPaise) + Math.round(deliveryCharge * 100);
  return { discountAmount: discountPaise / 100, finalTotal: totalPaise / 100, totalPaise };
}
