import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  Part,
  SchemaType,
  GenerativeModel,
  type Tool,
} from '@google/generative-ai';
import Groq from 'groq-sdk';
import { fetchBoundedRemoteBuffer } from '@backend/utils/safe-url';
import { PrismaService } from '@backend/services/prisma.service';
import { ProductService } from '@backend/services/product.service';

const ALLOWED_WHATSAPP_MEDIA_HOSTS = [
  'api.twilio.com',
  'media.twiliocdn.com',
] as const;

const DEFAULT_GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
] as const;

const GROQ_FALLBACK_MODELS = [
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
] as const;

const GEMINI_TIMEOUT_MS = 6_500;
const GROQ_TIMEOUT_MS = 4_500;
const TOTAL_TURN_BUDGET_MS = 18_000;
const MIN_GEMINI_RETRY_BUDGET_MS = 7_000;
const MIN_CALL_BUDGET_MS = 1_500;

const SYSTEM_INSTRUCTION = `You are a helpful and polite assistant for 'Anmol Vastralay', a luxury clothing and bridal wear store in Baliwan Sagar, Kuchaikote, Gopalganj, Bihar 841501.
You MUST ALWAYS reply in clear, professional English (or match the user if they clearly write in Hinglish).
You can help users with order tracking, store location, return policy (7-day hassle-free return for unused items with original tags), delivery policy (free delivery for active VIP Royal Club members; standard delivery fee shown at checkout; 5-7 business days), and checking new collections.
Keep your answers concise and friendly, suitable for chat. Do not use excessive markdown formatting.
Never invent order statuses, prices, or product availability.`;

const CHAT_TOOLS: Tool[] = [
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
];

interface LocalFunctionCall {
  name: string;
  args: Record<string, unknown>;
}

@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);
  private genAI: GoogleGenerativeAI | undefined;
  private model: GenerativeModel | undefined;
  private modelCandidates: string[] = [];
  private groq: Groq | undefined;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly productService: ProductService,
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (apiKey) {
      const configuredModel = this.config.get<string>('GEMINI_MODEL')?.trim();
      this.modelCandidates = Array.from(
        new Set([
          ...(configuredModel ? [configuredModel] : []),
          ...DEFAULT_GEMINI_MODELS,
        ]),
      );
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.createGeminiModel(this.modelCandidates[0]);
    }

    const groqApiKey = this.config.get<string>('GROQ_API_KEY')?.trim();
    if (groqApiKey) {
      this.groq = new Groq({
        apiKey: groqApiKey,
        timeout: GROQ_TIMEOUT_MS,
        maxRetries: 0,
      });
    }
  }

  private createGeminiModel(modelName: string): GenerativeModel {
    return this.genAI!.getGenerativeModel(
      {
        model: modelName,
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: CHAT_TOOLS,
      },
      { timeout: GEMINI_TIMEOUT_MS },
    );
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

  private async runWithGeminiModel(
    model: GenerativeModel,
    parts: Part[],
    sender: string | { userId: string | null },
    text: string,
    useTimeout: boolean,
    deadline: number,
  ): Promise<string> {
    const chat = model.startChat();
    const requestOptions = () => {
      if (!useTimeout) return undefined;
      const remaining = deadline - Date.now();
      if (remaining < MIN_CALL_BUDGET_MS) {
        throw new Error('Chat response budget exhausted before Gemini call');
      }
      return {
        signal: AbortSignal.timeout(Math.min(GEMINI_TIMEOUT_MS, remaining)),
      };
    };
    let result = useTimeout
      ? await chat.sendMessage(parts, requestOptions())
      : await chat.sendMessage(parts);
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
              items: order.items.map((i) => String(i.product.name)).join(', '),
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
            'We offer a 7-day hassle-free return policy for unused items with original tags.',
          delivery:
            'Active VIP Royal Club members receive free delivery. Standard delivery fee is shown at checkout, and delivery takes 5-7 business days.',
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

      const fnPayload = [
        {
          functionResponse: {
            name: call.name,
            response: functionResponse,
          },
        },
      ];
      result = useTimeout
        ? await chat.sendMessage(fnPayload, requestOptions())
        : await chat.sendMessage(fnPayload);
      response = result.response;
    }

    const reply = response.text()?.trim();
    if (!reply) {
      throw new Error('Empty response from Gemini model');
    }
    return reply;
  }

  private async runGroqFallback(
    userText: string,
    deadline: number,
  ): Promise<string | null> {
    if (!this.groq || !userText.trim()) return null;
    for (const model of GROQ_FALLBACK_MODELS) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_CALL_BUDGET_MS) break;
      const timeoutMs = Math.min(GROQ_TIMEOUT_MS, remaining);
      try {
        const completion = await this.groq.chat.completions.create(
          {
            model,
            messages: [
              {
                role: 'system',
                content: `${SYSTEM_INSTRUCTION} Live order lookup and catalog tools are temporarily unavailable in this fallback turn; direct users to /orders for order status or /collections to browse items.`,
              },
              { role: 'user', content: userText },
            ],
            max_tokens: 300,
            temperature: 0.4,
          },
          {
            timeout: timeoutMs,
            maxRetries: 0,
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
        const reply = completion.choices[0]?.message?.content?.trim();
        if (reply) {
          this.logger.log(`Chatbot replied via Groq fallback model: ${model}`);
          return reply;
        }
      } catch (err) {
        this.logger.warn(
          `Groq fallback model ${model} failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    return null;
  }

  async processMessage(
    sender: string | { userId: string | null },
    text: string,
    mediaUrl?: string,
    mimeType?: string,
  ): Promise<string> {
    const deadline = Date.now() + TOTAL_TURN_BUDGET_MS;
    if (!this.model && !this.groq) {
      this.logger.error('Neither Gemini nor Groq is configured.');
      return 'Sorry, the AI assistant is not configured right now.';
    }

    const parts: Part[] = [];
    if (text) {
      parts.push({ text });
    }

    if (mediaUrl && mimeType) {
      try {
        const { buffer, mimeType: safeMimeType } =
          await fetchBoundedRemoteBuffer(mediaUrl, {
            allowedHosts: ALLOWED_WHATSAPP_MEDIA_HOSTS,
            allowedMimePrefixes: ['image/', 'audio/'],
            maxBytes: 5 * 1024 * 1024,
            timeoutMs: 10_000,
          });
        parts.push({
          inlineData: {
            data: buffer.toString('base64'),
            mimeType: safeMimeType,
          },
        });
      } catch (error) {
        this.logger.error('Failed to fetch WhatsApp media:', error);
        return "I'm sorry, I could not load that attachment. Please try sending your question as text.";
      }
    }

    if (this.model) {
      const modelsToTry: Array<{
        name: string;
        model: GenerativeModel;
        useTimeout: boolean;
      }> = [
        {
          name: this.modelCandidates[0] || 'injected',
          model: this.model,
          useTimeout: Boolean(this.genAI),
        },
        ...(this.genAI
          ? this.modelCandidates.slice(1).map((name) => ({
              name,
              model: this.createGeminiModel(name),
              useTimeout: true,
            }))
          : []),
      ];

      for (const [index, candidate] of modelsToTry.entries()) {
        const remaining = deadline - Date.now();
        if (
          candidate.useTimeout &&
          (remaining < MIN_CALL_BUDGET_MS ||
            (index > 0 && !mediaUrl && this.groq && remaining < MIN_GEMINI_RETRY_BUDGET_MS))
        ) {
          this.logger.warn(
            `Skipping Gemini model ${candidate.name} due to low remaining budget (${remaining}ms)`,
          );
          break;
        }
        try {
          return await this.runWithGeminiModel(
            candidate.model,
            parts,
            sender,
            text,
            candidate.useTimeout,
            deadline,
          );
        } catch (error) {
          this.logger.warn(
            `Gemini chatbot model ${candidate.name} failed: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }

    if (!mediaUrl) {
      const fallbackReply = await this.runGroqFallback(text, deadline);
      if (fallbackReply) return fallbackReply;
    }

    return "I'm sorry, I'm temporarily unable to respond right now. Please try again in a moment.";
  }
}
