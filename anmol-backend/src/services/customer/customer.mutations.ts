import { PrismaService } from '@backend/services/prisma.service';
import type { Prisma } from '@prisma/client';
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
      data.dateOfBirth = input.dateOfBirth ? new Date(input.dateOfBirth) : null;
    }

    if (input.phone !== undefined) {
      let trimmedPhone = input.phone?.trim() || null;
      if (trimmedPhone) {
        trimmedPhone = trimmedPhone.replace(/[\s-]/g, '');
        if (/^\d{10}$/.test(trimmedPhone)) {
          trimmedPhone = `+91${trimmedPhone}`;
        }
      }

      const currentUser = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { phone: true },
      });

      if (currentUser?.phone !== trimmedPhone) {
        if (trimmedPhone) {
          const existing = await this.prisma.user.findFirst({
            where: { phone: trimmedPhone, id: { not: userId } },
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

    return this.prisma.user.update({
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
  }

  async uploadProfileImage(userId: string, imageBase64: string) {
    // Get current user to check if they already have a Cloudinary profile image
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profileImageId: true },
    });

    // Delete old Cloudinary image if exists (only if it's a Cloudinary image, not a Google URL)
    if (user?.profileImageId) {
      try {
        await this.cloudinary.deleteImage(user.profileImageId);
      } catch {
        // Ignore deletion errors
      }
    }

    const { url, publicId } = await this.cloudinary.uploadImage(
      imageBase64,
      'anmol/profiles',
    );

    return this.prisma.user.update({
      where: { id: userId },
      data: { profileImage: url, profileImageId: publicId },
      select: { id: true, profileImage: true },
    });
  }

  async removeProfileImage(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { profileImageId: true },
    });

    // Only delete from Cloudinary if it was uploaded via Cloudinary (has publicId)
    if (user?.profileImageId) {
      try {
        await this.cloudinary.deleteImage(user.profileImageId);
      } catch {
        // Ignore
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { profileImage: null, profileImageId: null },
      select: { id: true, profileImage: true },
    });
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
    // Delete previous unused OTPs for this type
    await this.prisma.otpCode.deleteMany({
      where: { userId, type: input.type, verified: false },
    });

    // Generate real 6-digit OTP
    const code = String(Math.floor(100000 + Math.random() * 900000));

    await this.prisma.otpCode.create({
      data: {
        userId,
        type: input.type,
        code,
        target: input.target,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 min
      },
    });

    // Send OTP via the appropriate channel
    let sent = false;
    if (input.type === 'PHONE') {
      const message = `🛍️ *Anmol Vastralay*\n\nHello! Your verification OTP code is:\n\n🔐 *${code}*\n\nThis code is valid for 10 minutes. Please do not share this code with anyone.\n\nThank you,\nTeam Anmol Vastralay`;

      if (this.whatsappWeb) {
        sent = await this.whatsappWeb.sendMessage(input.target, message);
      }

      if (!sent) {
        const status = this.whatsappWeb
          ? await this.whatsappWeb.getStatus()
          : null;
        if (!status?.isReady) {
          badRequest(
            'WhatsApp Web is currently not connected. Please connect WhatsApp via QR code in the Admin Panel.',
          );
        } else {
          badRequest(
            'Failed to deliver OTP to your WhatsApp number. Please check the number and try again.',
          );
        }
      }
    } else {
      sent = await this.otp.sendEmailOtp(input.target, code);
      if (!sent) {
        badRequest(
          'Failed to deliver Email OTP. Please check your email address.',
        );
      }
    }

    return {
      success: true,
      message:
        input.type === 'PHONE'
          ? `OTP sent to your WhatsApp (${input.target})`
          : `OTP sent to ${input.target}`,
    };
  }

  async verifyOtp(userId: string, input: z.infer<typeof VerifyOtpSchema>) {
    const otpRecord = await this.prisma.otpCode.findFirst({
      where: {
        userId,
        type: input.type,
        code: input.code,
        verified: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otpRecord) {
      badRequest('Invalid or expired OTP');
    }

    // Mark OTP as verified
    await this.prisma.otpCode.update({
      where: { id: otpRecord.id },
      data: { verified: true },
    });

    // Mark user's email/phone as verified
    const updateData =
      input.type === 'EMAIL'
        ? { emailVerified: true, email: otpRecord.target }
        : { phoneVerified: true, phone: otpRecord.target };

    const user = await this.prisma.user.update({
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
  }

  async changePassword(
    userId: string,
    input: z.infer<typeof ChangePasswordSchema>,
  ) {
    const user = await this.prisma.user.findUnique({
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
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    return { success: true };
  }

  async deleteAccount(
    userId: string,
    input: z.infer<typeof DeleteAccountSchema>,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { password: true, googleId: true, profileImageId: true },
    });

    if (!user) notFound('User');

    // For password-based accounts, verify password
    if (user.password) {
      const isValid = await bcrypt.compare(input.password, user.password);
      if (!isValid) {
        badRequest('Password is incorrect');
      }
    }

    // Clean up Cloudinary profile image if exists
    if (user.profileImageId) {
      try {
        await this.cloudinary.deleteImage(user.profileImageId);
      } catch {
        // Ignore
      }
    }

    // Cascade delete the user (addresses, cart, OTPs all cascade)
    await this.prisma.user.delete({ where: { id: userId } });

    return { success: true };
  }
}
