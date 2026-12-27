import { z } from 'zod';

const optionalTrimmed = (max: number) =>
  z.string().trim().max(max).optional().nullable();

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional().nullable(),
  dateOfBirth: z.string().trim().max(40).optional().nullable(), // ISO date string
});

export const UploadProfileImageSchema = z.object({
  image: z.string().min(10).max(8_000_000), // base64 data URI (~5MB binary max)
});

export const AddAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  fullName: z.string().trim().max(100).optional(),
  phone: z.string().trim().max(20).optional(),
  street: z.string().trim().min(1).max(250),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  country: z.string().trim().min(1).max(100),
  zipCode: z.string().trim().min(1).max(20),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export const UpdateAddressSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(40).optional(),
  fullName: optionalTrimmed(100),
  phone: optionalTrimmed(20),
  street: z.string().trim().min(1).max(250).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  state: z.string().trim().min(1).max(100).optional(),
  country: z.string().trim().min(1).max(100).optional(),
  zipCode: z.string().trim().min(1).max(20).optional(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export const DeleteAddressSchema = z.object({
  id: z.string().min(1),
});

export const SetDefaultAddressSchema = z.object({
  id: z.string().min(1),
});

export const SendOtpSchema = z.object({
  type: z.enum(['EMAIL', 'PHONE']),
  target: z.string().trim().min(3).max(254),
});

export const VerifyOtpSchema = z.object({
  type: z.enum(['EMAIL', 'PHONE']),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(6).max(128),
  newPassword: z.string().min(6).max(128),
});

export const DeleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
  confirmText: z.string().refine((v) => v === 'DELETE', {
    message: 'Please type DELETE to confirm',
  }),
});
