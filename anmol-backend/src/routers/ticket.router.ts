import {
  getPrimaryClient,
  publicProcedure,
  router,
  staffProcedure,
} from '@backend/config/trpc.config';
import { z } from 'zod';
import { notFound } from '@backend/config/trpc.config';

export const ticketRouter = router({
  contact: publicProcedure
    .input(
      z.object({
        requestId: z.string().uuid(),
        name: z.string().trim().min(1).max(120),
        email: z.string().trim().email().max(254),
        phone: z.string().trim().max(25),
        message: z.string().trim().min(1).max(3000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const id = 'web-' + input.requestId;
      return ctx.prisma.supportTicket.upsert({
        where: { id },
        update: {},
        select: { id: true },
        create: {
          id,
          userId: ctx.user?.id,
          contactEmail: input.email,
          subject: input.name,
          messages: {
            create: {
              sender: 'CUSTOMER',
              text:
                input.message +
                (input.phone ? '\nPhone provided: ' + input.phone : ''),
            },
          },
        },
      });
    }),

  getTickets: staffProcedure
    .input(
      z
        .object({
          status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      return ctx.prisma.supportTicket.findMany({
        where: {
          status: input?.status,
        },
        include: {
          user: { select: { name: true, phone: true } },
          _count: { select: { messages: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    }),

  getTicketDetails: staffProcedure
    .input(z.object({ ticketId: z.string() }))
    .query(async ({ ctx, input }) => {
      const ticket = await ctx.prisma.supportTicket.findUnique({
        where: { id: input.ticketId },
        include: {
          user: { select: { name: true, phone: true } },
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });
      if (!ticket) notFound('Ticket');
      return ticket;
    }),

  replyToTicket: staffProcedure
    .input(
      z.object({
        ticketId: z.string().min(1),
        text: z.string().max(4000),
        closeTicket: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const primary = getPrimaryClient(ctx.prisma);
      const ticket = await primary.supportTicket.findUnique({
        where: { id: input.ticketId },
        include: { user: { select: { phone: true } } },
      });

      if (!ticket) notFound('Ticket');

      // 1. Add message to DB
      const trimmed = input.text.trim();
      if (trimmed)
        await ctx.prisma.ticketMessage.create({
          data: {
            ticketId: ticket.id,
            sender: 'HUMAN',
            text: trimmed,
          },
        });

      // 2. Update ticket status if closing
      if (input.closeTicket) {
        await ctx.prisma.supportTicket.update({
          where: { id: ticket.id },
          data: { status: 'RESOLVED' },
        });
      } else if (ticket.status === 'OPEN') {
        await ctx.prisma.supportTicket.update({
          where: { id: ticket.id },
          data: { status: 'IN_PROGRESS' },
        });
      }

      // 3. Deliver reply via WhatsApp (non-web tickets) and report delivery status
      let delivered = true;
      if (trimmed && !ticket.contactEmail && ticket.user?.phone) {
        delivered = await ctx.services.whatsapp.sendMessage(
          ticket.user.phone,
          trimmed,
        );
      } else if (trimmed && ticket.contactEmail) {
        delivered = false; // Web contact replies require manual email dispatch until reply email method is wired
      }

      return { success: true, delivered };
    }),
});
