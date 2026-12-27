import { TRPCError } from '@trpc/server';
import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthService } from '@backend/services/auth.service';
import {
  publicProcedure,
  router,
  protectedProcedure,
} from '@backend/config/trpc.config';
import {
  LoginSchema,
  RegisterSchema,
  GoogleAuthSchema,
  VerifyOtpSchema,
} from '@backend/models/auth.model';

function authError(error: unknown): never {
  if (error instanceof UnauthorizedException)
    throw new TRPCError({ code: 'UNAUTHORIZED', message: error.message });
  if (error instanceof BadRequestException)
    throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
  if (error instanceof ConflictException)
    throw new TRPCError({ code: 'CONFLICT', message: error.message });
  throw new TRPCError({
    code: 'SERVICE_UNAVAILABLE',
    message:
      error instanceof ServiceUnavailableException
        ? error.message
        : 'Sign-in is temporarily unavailable. Please try again.',
    cause: error,
  });
}

export const createAuthRouter = (auth: AuthService) =>
  router({
    login: publicProcedure.input(LoginSchema).mutation(async ({ input }) => {
      try {
        return await auth.login(input.identifier, input.password);
      } catch (error) {
        authError(error);
      }
    }),

    register: publicProcedure
      .input(RegisterSchema)
      .mutation(async ({ input }) => {
        try {
          return await auth.register(input);
        } catch (error) {
          authError(error);
        }
      }),

    verifyOtp: publicProcedure
      .input(VerifyOtpSchema)
      .mutation(async ({ input }) => {
        try {
          return await auth.verifyOtp(input.email, input.code, input.type);
        } catch (error) {
          authError(error);
        }
      }),

    googleAuth: publicProcedure
      .input(GoogleAuthSchema)
      .mutation(async ({ input }) => {
        try {
          return await auth.googleAuth(input.credential);
        } catch (error) {
          authError(error);
        }
      }),

    me: protectedProcedure.query(({ ctx }) => ctx.user),
  });
