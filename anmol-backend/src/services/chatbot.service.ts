import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  Part,
  SchemaType,
  GenerativeModel,
} from '@google/generative-ai';
import { fetchBoundedRemoteBuffer } from '@backend/utils/safe-url';

const ALLOWED_WHATSAPP_MEDIA_HOSTS = [
  'api.twilio.com',
  'media.twiliocdn.com',
] as const;

interface LocalFunctionCall {
  name: string;
  args: Record<string, unknown>;
}
import { PrismaService } from '@backend/services/prisma.service';
import { ProductService } from '@backend/services/product.service';

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);
  private genAI: GoogleGenerativeAI | undefined;
  private model: GenerativeModel | undefined;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly productService: ProductService,
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({
        model: this.config.get<string>('GEMINI_MODEL') || 'gemini-flash-latest',
        systemInstruction: `You are a helpful and polite WhatsApp assistant for 'Anmol Vastralay', a luxury clothing and bridal wear store.
You MUST ALWAYS reply in clear, professional English.
Example: "Hello! Your order has been processed successfully."
You can help users with order tracking, store location, policies, and checking new collections.
Keep your answers concise and friendly, suitable for WhatsApp. Do not use excessive markdown formatting.`,
        tools: [
          {
            functionDeclarations: [
              {
                name: 'checkOrderStatus',
                description:
                  'Get the status and details of an order using order ID. Ask the user for order ID if not provided.',
                parameters: {
                  type: SchemaType.OBJECT,
                  properties: {
                    orderId: {
                      type: SchemaType.STRING,
                      description: 'The unique order ID',
                    },
                  },
                  required: ['orderId'],
                },
              },
              {
                name: 'getLatestCollection',
                description: 'Get the latest products available in the store.',
                parameters: { type: SchemaType.OBJECT, properties: {} },
              },
              {
                name: 'getStoreInfo',
                description:
                  'Get information about the store location, return policy, and delivery policy.',
                parameters: { type: SchemaType.OBJECT, properties: {} },
              },
              {
                name: 'escalateToHuman',
                description:
                  'Use this if the customer is angry, explicitly asks to speak to a human, or if you cannot solve their complex issue (e.g., complex refund, custom tailoring request, complaints).',
                parameters: {
                  type: SchemaType.OBJECT,
                  properties: {
                    subject: {
                      type: SchemaType.STRING,
                      description: "A short summary of the customer's issue.",
                    },
                  },
                  required: ['subject'],
                },
              },
            ],
          },
        ],
      });
    }
  }

  async findWhatsappUser(phone: string) {
    const digits = phone.replace(/^whatsapp:/, '').replace(/^\+/, '');
    if (!/^\d{10,15}$/.test(digits)) return null;
    const candidates = [digits, '+' + digits];
    if (/^91\d{10}$/.test(digits)) candidates.push(digits.slice(2));
    const users = await this.prisma.user.findMany({
      where: { phone: { in: candidates }, phoneVerified: true },
      select: { id: true },
      take: 2,
    });
    return users.length === 1 ? users[0] : null;
  }

  async processMessage(
    sender: string | { userId: string | null },
    text: string,
    mediaUrl?: string,
    mimeType?: string,
  ): Promise<string> {
    if (!this.model) {
      this.logger.error('Gemini model is not configured.');
      return 'Sorry, the AI assistant is not configured right now.';
    }

    try {
      const parts: Part[] = [];

      if (text) {
        parts.push({ text });
      }

      if (mediaUrl && mimeType) {
        const { buffer, mimeType: safeMimeType } =
          await fetchBoundedRemoteBuffer(mediaUrl, {
            allowedHosts: ALLOWED_WHATSAPP_MEDIA_HOSTS,
            allowedMimePrefixes: ['image/', 'audio/'],
            maxBytes: 5 * 1024 * 1024,
            timeoutMs: 10_000,
          });
        const base64 = buffer.toString('base64');
        parts.push({
          inlineData: {
            data: base64,
            mimeType: safeMimeType,
          },
        });
      }

      const chat = this.model.startChat();
      let result = await chat.sendMessage(parts);
      let response = result.response;

      const functionCalls =
        typeof response.functionCalls === 'function'
          ? response.functionCalls()
          : undefined;
      if (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0] as unknown as LocalFunctionCall;
        const customerId = async () =>
          typeof sender === 'string'
            ? (await this.findWhatsappUser(sender))?.id
            : sender.userId;
        let functionResponse: Record<string, unknown> = {};
        this.logger.log(`AI called function: ${call.name}`);

        if (call.name === 'checkOrderStatus') {
          const args = call.args;
          try {
            const userId = await customerId();
            const order = userId
              ? await this.prisma.$primary().order.findUnique({
                  where: { id: String(args.orderId), userId },
                  select: {
                    status: true,
                    totalAmount: true,
                    items: { select: { product: { select: { name: true } } } },
                  },
                })
              : null;

            if (order) {
              functionResponse = {
                status: order.status,
                totalAmount: order.totalAmount,
                items: order.items
                  .map((i) => String(i.product.name))
                  .join(', '),
              };
            } else {
              functionResponse = {
                error: 'Order not found or you are not authorized to view it.',
              };
            }
          } catch (e: unknown) {
            this.logger.debug(e);
            functionResponse = { error: 'Invalid order ID format' };
          }
        } else if (call.name === 'getLatestCollection') {
          try {
            const products = await this.productService.list({
              page: 1,
              pageSize: 3,
            });
            functionResponse = {
              products: products.items.map(
                (p: { name: string; sellingPrice: number }) => ({
                  name: p.name,
                  price: p.sellingPrice,
                }),
              ),
            };
          } catch (e: unknown) {
            this.logger.debug(e);
            functionResponse = { error: 'Could not fetch products' };
          }
        } else if (call.name === 'getStoreInfo') {
          functionResponse = {
            location:
              'Anmol Vastralay, Baliwan Sagar, Kuchaikote, Gopalganj, Bihar 841501',
            returnPolicy:
              'We offer a 7-day hassle-free return policy for unused items.',
            delivery:
              'Standard delivery takes 5-7 business days. Check your delivery fee at checkout.',
          };
        } else if (call.name === 'escalateToHuman') {
          try {
            const userId = await customerId();
            if (userId) {
              const safeSubject = String(call.args.subject || 'Support Request')
                .trim()
                .slice(0, 120);
              const safeText = (text || '[Media attachment]').slice(0, 2000);
              const existingTicket = await this.prisma
                .$primary()
                .supportTicket.findFirst({
                  where: {
                    userId,
                    status: { in: ['OPEN', 'IN_PROGRESS'] },
                  },
                  select: { id: true },
                });
              const ticket = existingTicket
                ? await this.prisma.$primary().supportTicket.update({
                    where: { id: existingTicket.id },
                    data: {
                      messages: {
                        create: {
                          sender: 'CUSTOMER',
                          text: safeText,
                        },
                      },
                    },
                  })
                : await this.prisma.$primary().supportTicket.create({
                    data: {
                      userId,
                      subject: safeSubject,
                      status: 'OPEN',
                      messages: {
                        create: [
                          {
                            sender: 'AI',
                            text: `Escalated reason: ${safeSubject}`,
                          },
                          {
                            sender: 'CUSTOMER',
                            text: safeText,
                          },
                        ],
                      },
                    },
                  });
              functionResponse = {
                success: true,
                ticketId: ticket.id,
                messageToUser:
                  'Ticket has been created. A human agent will contact them shortly.',
              };
            } else {
              functionResponse = {
                error:
                  'Customer is not registered. Ask them to register on our website first.',
              };
            }
          } catch (e: unknown) {
            this.logger.debug(e);
            functionResponse = { error: 'Failed to create ticket.' };
          }
        }

        result = await chat.sendMessage([
          {
            functionResponse: {
              name: call.name,
              response: functionResponse,
            },
          },
        ]);
        response = result.response;
      }

      return response.text();
    } catch (error) {
      this.logger.error('Error in chatbot service processing:', error);
      return 'Maaf karna, abhi main kuch samajh nahi paa raha hoon. Kripya thodi der baad try karein.';
    }
  }
}
