import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { PrismaService } from '@backend/services/prisma.service';
import { EmailService } from '@backend/services/email.service';
import { OtpService } from '@backend/services/otp.service';
import { redis } from '@backend/config/redis.config';

export type AuthUser = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  profileImage: string | null;
  gender: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  role: UserRole;
};

type JwtPayload = {
  sub: string;
  role: UserRole;
};

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private googleClient: OAuth2Client;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly emailService: EmailService,
    private readonly otpService: OtpService,
  ) {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    this.googleClient = new OAuth2Client(clientId);
  }

  async onModuleInit() {
    await this.ensureAdminAccount();
  }

  /**
   * Ensures an administrator account exists in the database with a bcrypt-hashed password.
   * Eliminates hardcoded authentication bypasses while guaranteeing initial deployment access.
   */
  private async ensureAdminAccount(): Promise<void> {
    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD?.trim();

    if (!adminEmail || !adminPassword) return;

    try {
      const existing = await this.prisma.$primary().user.findFirst({
        where: { email: adminEmail },
      });

      if (!existing) {
        const hashedPassword = await bcrypt.hash(adminPassword, 10);
        await this.prisma.user.create({
          data: {
            email: adminEmail,
            name: 'Administrator',
            password: hashedPassword,
            role: UserRole.ADMIN,
            emailVerified: true,
          },
        });
        this.logger.log(
          `Database-backed Admin account initialized for ${adminEmail}`,
        );
      } else {
        const updates: {
          role?: UserRole;
          emailVerified?: boolean;
          password?: string;
        } = {};
        if (existing.role !== UserRole.ADMIN) {
          updates.role = UserRole.ADMIN;
        }
        if (!existing.emailVerified) {
          updates.emailVerified = true;
        }
        // If the admin user exists but has no password set, set their hashed password
        if (!existing.password) {
          updates.password = await bcrypt.hash(adminPassword, 10);
        }
        if (Object.keys(updates).length > 0) {
          await this.prisma.user.update({
            where: { id: existing.id },
            data: updates,
          });
        }
      }
    } catch (err: any) {
      this.logger.warn(
        `Admin auto-provisioning deferred: ${err?.message || err}`,
      );
    }
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }

  private generateOtp(): string {
    // Cryptographically secure 6-digit OTP
    return crypto.randomInt(100000, 1000000).toString();
  }

  async login(
    identifier: string,
    password: string,
  ): Promise<{
    success: boolean;
    message: string;
    email: string;
    type: string;
  }> {
    const rawId = identifier.trim();
    const normalizedEmail = rawId.includes('@') ? rawId.toLowerCase() : rawId;
    const rateKey = `ratelimit:login:${normalizedEmail}`;
    try {
      const attempts = await redis.incr(rateKey);
      if (attempts === 1) await redis.expire(rateKey, 900);
      if (attempts > 15) {
        throw new UnauthorizedException(
          'Too many login attempts. Please try again in 15 minutes.',
        );
      }
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
    }

    const record = await this.prisma.$primary().user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone: rawId }],
      },
    });

    if (!record) {
      await bcrypt.compare(
        password,
        '$2b$10$CwTycUXWue0Thq9StjUM0uJ8l4X8yT7j9dH8pA8x2lB8w8F8nM8aS',
      );
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!record.password) {
      throw new UnauthorizedException(
        'This account uses Google Sign-In. Please use the Google button to log in.',
      );
    }

    if (!(await bcrypt.compare(password, record.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await redis.del(rateKey).catch(() => {});

    const targetEmail = record.email?.trim().toLowerCase();
    if (!targetEmail) {
      throw new UnauthorizedException(
        'Account has no email for OTP verification. Please contact support.',
      );
    }

    await this.issueOtp(targetEmail, 'LOGIN');
    return {
      success: true,
      message: 'OTP sent to email',
      email: targetEmail,
      type: 'LOGIN',
    };
  }

  private async issueOtp(
    email: string,
    purpose: 'LOGIN' | 'REGISTER',
    registration?: { name: string; phone: string | null; password: string },
  ) {
    if (await redis.get(`otp:lockout:${email}`)) {
      throw new UnauthorizedException(
        'Too many failed OTP attempts. Account temporarily locked for 15 minutes.',
      );
    }
    const rateKey = `ratelimit:otp:${email}`;
    const otpKey = `otp:${purpose}:${email}`;
    const code = this.generateOtp();
    // Keep the six-digit code first so Redis can compare it without parsing account data.
    const challenge = registration
      ? code + ':' + JSON.stringify(registration)
      : code;
    const nonce = crypto.randomUUID();
    const issued = await redis.eval(
      `
      if not redis.call('SET', KEYS[1], ARGV[1], 'EX', 60, 'NX') then return 0 end
      redis.call('SET', KEYS[2], ARGV[2], 'EX', 600)
      redis.call('DEL', KEYS[3])
      return 1
    `,
      3,
      rateKey,
      otpKey,
      `otp:attempts:${purpose}:${email}`,
      nonce,
      challenge,
    );
    if (!issued)
      throw new UnauthorizedException(
        'Please wait 60 seconds before requesting another OTP',
      );
    const sent = await this.otpService
      .sendEmailOtp(email, code)
      .catch(() => false);
    if (!sent) {
      // A slow mail provider must not discard a newer challenge.
      await redis.eval(
        `
        if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('DEL', KEYS[1]) end
        if redis.call('GET', KEYS[2]) == ARGV[2] then redis.call('DEL', KEYS[2]) end
        return 1
      `,
        2,
        rateKey,
        otpKey,
        nonce,
        challenge,
      );
      throw new BadRequestException(
        'Failed to send OTP email. Please try again.',
      );
    }
  }

  async register(input: {
    email?: string;
    phone?: string;
    name: string;
    password: string;
  }) {
    const email = input.email?.trim().toLowerCase();
    if (!email)
      throw new BadRequestException('Email is required for MFA registration');
    const existing = await this.prisma.$primary().user.findFirst({
      where: {
        OR: [{ email }, ...(input.phone ? [{ phone: input.phone }] : [])],
      },
      select: { email: true },
    });
    if (existing)
      throw new ConflictException(
        existing.email?.toLowerCase() === email
          ? 'Email already exists'
          : 'Phone number already exists',
      );
    // Keep pending details with the expiring challenge. Don't reserve an email or phone until verification.
    await this.issueOtp(email, 'REGISTER', {
      name: input.name,
      phone: input.phone || null,
      password: await this.hashPassword(input.password),
    });
    return {
      success: true,
      message: 'OTP sent to email',
      email,
      type: 'REGISTER',
    };
  }
  async verifyOtp(
    emailInput: string,
    code: string,
    type: string,
  ): Promise<{ token: string; user: AuthUser }> {
    const email = emailInput.trim().toLowerCase();
    const purpose = (type || 'LOGIN').toUpperCase();
    const lockoutKey = `otp:lockout:${email}`;
    if (await redis.get(lockoutKey)) {
      throw new UnauthorizedException(
        'Too many failed attempts. Account temporarily locked for 15 minutes.',
      );
    }

    const otpKey = `otp:${purpose}:${email}`;
    const attemptsKey = `otp:attempts:${purpose}:${email}`;

    // Check and consume the purpose-specific code in a single Redis operation.
    const result = await redis.eval(
      `
      if redis.call('EXISTS', KEYS[3]) == 1 then return -2 end
      local stored = redis.call('GET', KEYS[1])
      if not stored then return -1 end
      if string.sub(stored, 1, 6) == ARGV[1] then
        redis.call('DEL', KEYS[1], KEYS[2])
        if string.sub(stored, 7, 7) == ':' then return string.sub(stored, 8) end
        return 0
      end
      local attempts = redis.call('INCR', KEYS[2])
      redis.call('EXPIRE', KEYS[2], 600)
      if attempts >= 5 then
        redis.call('DEL', KEYS[1], KEYS[2])
        redis.call('SET', KEYS[3], '1', 'EX', 900)
        return -2
      end
      return attempts
    `,
      3,
      otpKey,
      attemptsKey,
      lockoutKey,
      code.trim(),
    );
    if (result === -2)
      throw new UnauthorizedException(
        'Account temporarily locked for 15 minutes.',
      );
    const pending =
      purpose === 'REGISTER' && typeof result === 'string'
        ? (JSON.parse(result) as {
            name: string;
            password: string;
            phone: string | null;
          })
        : null;
    if (result !== 0 && !pending)
      throw new UnauthorizedException('Invalid or expired OTP code');

    const primary = this.prisma.$primary();
    const userRecord = pending
      ? await primary.user
          .create({
            data: {
              email,
              name: pending.name,
              phone: pending.phone,
              password: pending.password,
              role: 'CUSTOMER',
              emailVerified: true,
            },
          })
          .catch((err: unknown) => {
            if ((err as { code?: string }).code === 'P2002')
              throw new BadRequestException(
                'Email or phone number is already registered.',
              );
            throw err;
          })
      : await primary.user.findUnique({ where: { email } });
    if (pending && userRecord) {
      void this.emailService
        .sendWelcomeEmail(userRecord.email, userRecord.name)
        .catch(() => this.logger.warn('Welcome email could not be sent.'));
    }
    if (!userRecord) {
      throw new UnauthorizedException('User not found');
    }

    if (!userRecord.emailVerified) {
      await this.prisma.user.update({
        where: { id: userRecord.id },
        data: { emailVerified: true },
      });
      userRecord.emailVerified = true;
    }

    const user = this.sanitize(userRecord);
    const token = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    } satisfies JwtPayload);

    return { token, user };
  }

  async googleAuth(
    credential: string,
  ): Promise<{ token: string; user: AuthUser }> {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      throw new ServiceUnavailableException('Google Sign-In is not configured');
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid Google token');
    }

    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Invalid Google token');
    }

    const googleId = payload.sub;
    const email = payload.email ? payload.email.trim().toLowerCase() : null;
    const name = payload.name || null;
    const picture = payload.picture || null; // Google profile image URL

    const primary = this.prisma.$primary();
    let record = await primary.user.findUnique({ where: { googleId } });
    if (!record) {
      if (!email || payload.email_verified !== true) {
        throw new UnauthorizedException(
          'Google did not verify this email address.',
        );
      }
      record = await primary.user.findUnique({ where: { email } });
      // Never auto-link privileged accounts (must keep password + email OTP MFA),
      // and only link customer accounts when Google manages the mailbox.
      if (
        record &&
        (record.googleId ||
          record.role === UserRole.ADMIN ||
          record.role === UserRole.STAFF ||
          (!email.endsWith('@gmail.com') && !payload.hd))
      ) {
        throw new UnauthorizedException(
          'Use the original sign-in method for this account.',
        );
      }
    }

    if (record) {
      const updateData: Record<string, unknown> = {};
      if (!record.googleId) updateData.googleId = googleId;
      if (picture && !record.profileImage) updateData.profileImage = picture;
      if (
        email &&
        email === record.email &&
        payload.email_verified === true &&
        !record.emailVerified
      )
        updateData.emailVerified = true;
      if (Object.keys(updateData).length > 0) {
        record = await primary.user.update({
          where: { id: record.id, AND: { googleId: record.googleId } },
          data: updateData,
        });
      }
    } else {
      // Create new user with Google profile picture stored directly
      record = await this.prisma.user.create({
        data: {
          googleId,
          email,
          name,
          profileImage: picture, // Store Google image URL as-is
          emailVerified: !!email, // Google already verified the email
          role: 'CUSTOMER',
        },
      });
      this.emailService
        .sendWelcomeEmail(record.email, record.name)
        .catch((error) =>
          console.error('Failed to send Google welcome email', error),
        );
    }

    const user = this.sanitize(record);
    const jwtToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    } satisfies JwtPayload);

    return { token: jwtToken, user };
  }

  async getUserFromToken(token: string | undefined): Promise<AuthUser | null> {
    if (!token) return null;

    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      if (!payload.sub || payload.sub === 'admin') return null;

      const record = await this.prisma.$primary().user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          phone: true,
          name: true,
          profileImage: true,
          gender: true,
          emailVerified: true,
          phoneVerified: true,
          role: true,
        },
      });
      if (!record) return null;
      return this.sanitize(record);
    } catch {
      return null;
    }
  }

  private sanitize(user: {
    id: string;
    email: string | null;
    phone: string | null;
    name: string | null;
    profileImage?: string | null;
    gender?: string | null;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    role: UserRole;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      name: user.name,
      profileImage: user.profileImage ?? null,
      gender: user.gender ?? null,
      emailVerified: user.emailVerified ?? false,
      phoneVerified: user.phoneVerified ?? false,
      role: user.role,
    };
  }
}
