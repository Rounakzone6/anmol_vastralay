import { z } from 'zod';

export const UpdateMembershipPlanSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  price: z.number().finite().min(1).max(1_000_000), // Razorpay requires >= ₹1 (100 paise)
  durationDays: z.number().int().min(1).max(3650).optional(), // Default: 365
  deliveryCharge: z.number().finite().min(0).max(10_000).optional(), // Non-member delivery fee (e.g. ₹20)
  benefits: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  isActive: z.boolean().optional(),
});

export const VerifyMembershipPaymentSchema = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string(),
});
