import { z } from 'zod';

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(6).max(128),
});

export const RegisterSchema = z
  .object({
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().trim().min(10).max(20).optional(),
    name: z.string().trim().min(2).max(100),
    password: z.string().min(6).max(128),
  })
  .refine((data) => data.email || data.phone, {
    message: 'Either email or phone number is required',
  });

export const GoogleAuthSchema = z.object({
  credential: z.string().min(1).max(8192),
});

export const VerifyOtpSchema = z.object({
  email: z.string().trim().email().max(254),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  type: z.enum(['LOGIN', 'REGISTER']),
});
