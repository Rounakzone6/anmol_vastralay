import { StaffList } from '@backend/models/staff-list';
import {
  protectedProcedure,
  router,
  staffProcedure,
} from '@backend/config/trpc.config';
import { VerifyRazorpayPaymentSchema } from '@backend/models/payment.model';

export const paymentRouter = router({
  getPaymentHistory: protectedProcedure.query(async ({ ctx }) => {
    return ctx.services.payment.getPaymentHistory(ctx.user.id);
  }),

  adminGetPayments: staffProcedure
    .input(StaffList)
    .query(async ({ ctx, input }) => {
      return ctx.services.payment.adminGetPayments(input);
    }),

  verifyRazorpayPayment: protectedProcedure
    .input(VerifyRazorpayPaymentSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.services.payment.verifyRazorpayPayment(ctx.user.id, input);
    }),
});
