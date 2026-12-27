export function paymentProof(orderId: string, response: unknown) {
  if (!response || typeof response !== 'object') return null;
  const fields = response as Record<string, unknown>;
  const paymentId = fields.razorpay_payment_id;
  const signature = fields.razorpay_signature;
  if (!orderId || orderId !== fields.razorpay_order_id ||
      typeof paymentId !== 'string' || !paymentId.trim() ||
      typeof signature !== 'string' || !signature.trim()) return null;

  // Only the server can confirm these fields and activate the membership.
  return {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
  };
}

export function canRetryVerification(code?: string) {
  // A network interruption may leave the client without a tRPC error code.
  return !code || ['CONFLICT', 'BAD_GATEWAY', 'SERVICE_UNAVAILABLE', 'TIMEOUT', 'GATEWAY_TIMEOUT'].includes(code);
}
