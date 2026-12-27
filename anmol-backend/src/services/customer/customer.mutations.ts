import { randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '@backend/services/prisma.service';
import type { Prisma } from '@prisma/client';
import { redis } from '@backend/config/redis.config';
import { CloudinaryService } from '@backend/services/cloudinary.service';
import { AuthService } from '@backend/services/auth.service';
import { OtpService } from '@backend/services/otp.service';
import { WhatsappWebService } from '@backend/services/whatsapp-web.service';
import { z } from 'zod';
import * as bcrypt from 'bcryptjs';
import {
  UpdateProfileSchema,
  AddAddressSchema,
  UpdateAddressSchema,
  SendOtpSchema,
  VerifyOtpSchema,
  ChangePasswordSchema,
  DeleteAccountSchema,
} from '@backend/models/customer.model';
import { badRequest, notFound } from '@backend/config/trpc.config';

function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s-]/g, '');
  return /^\d{10}$/.test(cleaned) ? `+91${cleaned}` : cleaned;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidE164(phone: string): boolean {
  return /^\+\d{10,15}$/.test(phone);
}

function timingSafeCodeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export class CustomerMutations {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly whatsappWeb?: WhatsappWebService,
  ) {}

  async updateProfile(
    userId: string,
    input: z.infer<typeof UpdateProfileSchema>,
  ) {
    const data: Record<string, unknown> = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.gender !== undefined) data.gender = input.gender;
    if (input.dateOfBirth !== undefined) {
      if (input.dateOfBirth) {
        const parsedDob = new Date(input.dateOfBirth);
        if (Number.isNaN(parsedDob.getTime())) {
          badRequest('Invalid date of birth');
        }
        data.dateOfBirth = parsedDob;
      } else {
        data.dateOfBirth = null;
      }
    }

    const primary = this.prisma.$primary();

    if (input.phone !== undefined) {
      const trimmedPhone = input.phone?.trim()
        ? normalizePhone(input.phone)
        : null;
      if (trimmedPhone && !isValidE164(trimmedPhone)) {
        badRequest('Please enter a valid phone number');
      }

      const currentUser = await primary.user.findUnique({
        where: { id: userId },
        select: { phone: true },
      });

      if (currentUser?.phone !== trimmedPhone) {
        if (trimmedPhone) {
          const existing = await primary.user.findFirst({
            where: { phone: trimmedPhone, id: { not: userId } },
            select: { id: true },
          });
          if (existing) {
            badRequest(
              'This phone number is already registered to another account',
            );
          }
        }
        data.phone = trimmedPhone;
        data.phoneVerified = false; // Reset verification status if phone changed
      }
    }

    try {
      return await primary.user.update({
        where: { id: userId },
        data,
        select: {
          id: true,
          email: true,
          phone: true,
          name: true,
          profileImage: true,
          gender: true,
          dateOfBirth: true,
          emailVerified: true,
          phoneVerified: true,
          role: true,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        badRequest(
          'This phone number is already registered to another account',
        );
      }
      throw err;
    }
  }

  async uploadProfileImage(userId: string, imageBase64: string) {
    const primary = this.prisma.$primary();
    const user = await primary.user.findUnique({
      where: { id: userId },
      select: { profileImageId: true },
    });

    // Upload new image BEFORE deleting the old asset so failed uploads never lose existing photos
    const { url, publicId } = await this.cloudinary.uploadImage(
      imageBase64,
      'anmol/profiles',
    );

    const updated = await primary.user.update({
      where: { id: userId },
      data: { profileImage: url, profileImageId: publicId },
      select: { id: true, profileImage: true },
    });

    if (user?.profileImageId && user.profileImageId !== publicId) {
      try {
        await this.cloudinary.deleteImage(user.profileImageId);
      } catch {
        // Ignore cleanup failure for obsolete image
      }
    }

    return updated;
  }

  async removeProfileImage(userId: string) {
    const primary = this.prisma.$primary();
    const user = await primary.user.findUnique({
      where: { id: userId },
      select: { profileImageId: true },
    });

    // Commit DB update first so failed DB writes never leave a dangling broken URL
    const updated = await primary.user.update({
      where: { id: userId },
      data: { profileImage: null, profileImageId: null },
      select: { id: true, profileImage: true },
    });

    if (user?.profileImageId) {
      try {
        await this.cloudinary.deleteImage(user.profileImageId);
      } catch {
        // Ignore cleanup failure
      }
    }

    return updated;
  }

  // Serialize address changes for the same customer, including concurrent first addresses.
  private async changeAddresses<T>(
    userId: string,
    change: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const result = await change(tx);
      const preferred = await tx.address.findFirst({
        where: {userId},
        orderBy: [{isDefault:'desc'}, {createdAt:'asc'}, {id:'asc'}],
        select: {id:true, isDefault:true},
      });
      if (preferred) {
        await tx.address.updateMany({
          where: {userId, id:{not:preferred.id}, isDefault:true},
          data: {isDefault:false},
        });
        if (!preferred.isDefault) {
          await tx.address.update({where:{id:preferred.id}, data:{isDefault:true}});
        }
      }
      return result;
    });
  }

  async addAddress(userId: string, input: z.infer<typeof AddAddressSchema>) {
    return this.changeAddresses(userId, async tx=>{
      if (input.isDefault) await tx.address.updateMany({where:{userId,isDefault:true},data:{isDefault:false}});
      const isDefault = input.isDefault || !(await tx.address.count({where:{userId}}));
      return tx.address.create({data:{...input, userId, isDefault}});
    });
  }

  async updateAddress(userId:string, input:z.infer<typeof UpdateAddressSchema>) {
    const { id, ...data } = input;
    return this.changeAddresses(userId, async tx=>{
      const current = await tx.address.findUnique({where:{id,userId}});
      if (!current) notFound('Address');
      if (data.isDefault) {
        await tx.address.updateMany({where:{userId,id:{not:id},isDefault:true},data:{isDefault:false}});
      } else if (current.isDefault && data.isDefault === false) {
        const other = await tx.address.findFirst({where:{userId,id:{not:id}}, orderBy:{createdAt:'asc'}});
        if (other) await tx.address.update({where:{id:other.id},data:{isDefault:true}});
        else data.isDefault = true;
      }
      return tx.address.update({where:{id,userId},data});
    });
  }

  async deleteAddress(userId:string, addressId:string) {
    return this.changeAddresses(userId,async tx=>{
      const removed = await tx.address.deleteMany({where:{id:addressId,userId}});
      if (!removed.count) notFound('Address');
      return {success:true};
    });
  }

  async setDefaultAddress(userId:string,addressId:string) {
    return this.updateAddress(userId,{id:addressId,isDefault:true});
  }

  async sendOtp(userId: string, input: z.infer<typeof SendOtpSchema>) {
    const primary = this.prisma.$primary();
    const target =
      input.type === 'EMAIL'
        ? input.target.trim().toLowerCase()
        : normalizePhone(input.target);

    if (input.type === 'EMAIL' && !isValidEmail(target)) {
      badRequest('Please enter a valid email address');
    }
    if (input.type === 'PHONE' && !isValidE164(target)) {
      badRequest('Please enter a valid phone number');
    }

    const lockoutKey = `profile-otp:lockout:${userId}:${input.type}`;
    const rateKey = `ratelimit:profile-otp:${userId}:${input.type}`;
    const attemptsKey = `profile-otp:attempts:${userId}:${input.type}`;
    if (await redis.get(lockoutKey)) {
      badRequest(
        'Too many failed verification attempts. Please try again in 15 minutes.',
      );
    }
    const acquired = await redis.set(rateKey, '1', 'EX', 60, 'NX');
    if (!acquired) {
      badRequest('Please wait 60 seconds before requesting another OTP');
    }

    const existingOwner = await primary.user.findFirst({
      where: {
        id: { not: userId },
        ...(input.type === 'EMAIL' ? { email: target } : { phone: target }),
      },
      select: { id: true },
    });
    if (existingOwner) {
      await redis.del(rateKey).catch(() => {});
      badRequest(
        input.type === 'EMAIL'
          ? 'This email address is already registered to another account'
          : 'This phone number is already registered to another account',
      );
    }

    // Delete previous unused OTPs for this type and reset attempts
    await primary.otpCode.deleteMany({
      where: { userId, type: input.type, verified: false },
    });
    await redis.del(attemptsKey).catch(() => {});

    // Cryptographically secure 6-digit OTP
    const code = randomInt(100000, 1000000).toString();

    const record = await primary.otpCode.create({
      data: {
        userId,
        type: input.type,
        code,
        target,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min
      },
    });

    // Send OTP via the appropriate channel
    let sent = false;
    if (input.type === 'PHONE') {
      const message = `🛍️ *Anmol Vastralay*\n\nHello! Your verification OTP code is:\n\n🔐 *${code}*\n\nThis code is valid for 10 minutes. Please do not share this code with anyone.\n\nThank you,\nTeam Anmol Vastralay`;

      if (this.whatsappWeb) {
        sent = await this.whatsappWeb.sendMessage(target, message);
      }

      if (!sent) {
        await primary.otpCode.deleteMany({ where: { id: record.id } });
        await redis.del(rateKey).catch(() => {});
        const status = this.whatsappWeb
          ? await this.whatsappWeb.getStatus()
          : null;
        if (!status?.isReady) {
          badRequest(
            'WhatsApp verification is temporarily unavailable. Please try again shortly.',
          );
        } else {
          badRequest(
            'Failed to deliver OTP to your WhatsApp number. Please check the number and try again.',
          );
        }
      }
    } else {
      sent = await this.otp.sendEmailOtp(target, code);
      if (!sent) {
        await primary.otpCode.deleteMany({ where: { id: record.id } });
        await redis.del(rateKey).catch(() => {});
        badRequest(
          'Failed to deliver Email OTP. Please check your email address.',
        );
      }
    }

    return {
      success: true,
      message:
        input.type === 'PHONE'
          ? `OTP sent to your WhatsApp (${target})`
          : `OTP sent to ${target}`,
    };
  }

  async verifyOtp(userId: string, input: z.infer<typeof VerifyOtpSchema>) {
    const primary = this.prisma.$primary();
    const lockoutKey = `profile-otp:lockout:${userId}:${input.type}`;
    const attemptsKey = `profile-otp:attempts:${userId}:${input.type}`;

    if (await redis.get(lockoutKey)) {
      badRequest(
        'Too many failed attempts. Please try again in 15 minutes.',
      );
    }

    const otpRecord = await primary.otpCode.findFirst({
      where: {
        userId,
        type: input.type,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord || !timingSafeCodeMatch(otpRecord.code, input.code.trim())) {
      const attempts = await redis.incr(attemptsKey);
      if (attempts === 1) {
        await redis.expire(attemptsKey, 600);
      }
      if (attempts >= 5) {
        await primary.otpCode.deleteMany({
          where: { userId, type: input.type, verified: false },
        });
        await redis.del(attemptsKey).catch(() => {});
        await redis.set(lockoutKey, '1', 'EX', 900);
        badRequest(
          'Too many failed attempts. Please try again in 15 minutes.',
        );
      }
      badRequest('Invalid or expired OTP');
    }

    // Consume OTP atomically so concurrent requests cannot reuse it
    const consumed = await primary.otpCode.updateMany({
      where: {
        id: otpRecord.id,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      data: { verified: true },
    });
    if (consumed.count !== 1) {
      badRequest('Invalid or expired OTP');
    }
    await redis.del(attemptsKey).catch(() => {});

    const updateData =
      input.type === 'EMAIL'
        ? { emailVerified: true, email: otpRecord.target.trim().toLowerCase() }
        : { phoneVerified: true, phone: normalizePhone(otpRecord.target) };

    try {
      const user = await primary.user.update({
        where: { id: userId },
        data: updateData,
        select: {
          id: true,
          email: true,
          phone: true,
          emailVerified: true,
          phoneVerified: true,
        },
      });
      return { success: true, user };
    } catch (err: any) {
      if (err?.code === 'P2002') {
        badRequest(
          input.type === 'EMAIL'
            ? 'This email address is already registered to another account'
            : 'This phone number is already registered to another account',
        );
      }
      throw err;
    }
  }

  async changePassword(
    userId: string,
    input: z.infer<typeof ChangePasswordSchema>,
  ) {
    const primary = this.prisma.$primary();
    const user = await primary.user.findUnique({
      where: { id: userId },
      select: { password: true },
    });

    if (!user?.password) {
      badRequest(
        'Your account uses Google Sign-In and does not have a password set.',
      );
    }

    const isValid = await bcrypt.compare(input.currentPassword, user.password);
    if (!isValid) {
      badRequest('Current password is incorrect');
    }

    const hashedPassword = await this.auth.hashPassword(input.newPassword);
    await primary.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { success: true };
  }

  async deleteAccount(
    userId: string,
    input: z.infer<typeof DeleteAccountSchema>,
  ) {
    const primary = this.prisma.$primary();
    const user = await primary.user.findUnique({
      where: { id: userId },
      select: { password: true, googleId: true, profileImageId: true },
    });

    if (!user) notFound('User');

    if (!user.password) {
      badRequest(
        'Google Sign-In accounts cannot be deleted with a password. Please contact support to verify and delete your account.',
      );
    }

    const isValid = await bcrypt.compare(input.password, user.password);
    if (!isValid) {
      badRequest('Password is incorrect');
    }

    try {
      await primary.user.delete({ where: { id: userId } });
    } catch (err: any) {
      if (err?.code === 'P2003') {
        badRequest(
          'Your account has order or payment records that must be retained. Please contact support to close or anonymize your account.',
        );
      }
      throw err;
    }

    // Purge Redis cart state and obsolete profile image ONLY after DB deletion succeeds
    await Promise.allSettled([
      redis.del(`cart:${userId}`),
      redis.zrem('carts:updated_at', userId),
      redis.srem('carts:reminded', userId),
      user.profileImageId
        ? this.cloudinary.deleteImage(user.profileImageId)
        : Promise.resolve(),
    ]);

    return { success: true };
  }
}
