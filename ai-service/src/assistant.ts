import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { stepCountIs, streamText, tool, type LanguageModel, type ModelMessage } from 'ai';
import { z } from 'zod';
import { config } from './config.js';
import {
  getCheckoutData,
  getOrderDetails,
  searchProducts,
} from './backend-api.js';
import fs from 'node:fs/promises';

const SYSTEM_PROMPT = `
You are the official Customer Care AI Agent for Anmol Vastralay, a premium clothing store in Gopalganj, Bihar.
Reply in clear English or Hinglish, matching the user's language. Be polite, concise, and accurate.
Use the supplied knowledge base for store policies. Never invent product availability, prices, order status, or policies.

You can:
- Answer store, shipping, returns, and contact questions from the knowledge base.
- Search live products using searchProducts whenever the user asks what is available.
- Get a user's order details only when an order ID is provided and the request is authenticated.
- Use getCheckoutSummary to show cart items and the merchandise subtotal. The selling price already includes product discounts.
- For all purchases, including COD, send the customer to [Checkout](/checkout) to review availability, delivery fee, coupons, address and final price and explicitly confirm their order.

This chat is read-only. Never claim that you placed, modified, cancelled or refunded an order. Even if the customer agrees in chat, they must confirm on the website.
`;

const google = createGoogleGenerativeAI({ apiKey: config.geminiApiKey });

let cachedKnowledgeBase: string | null = null;
async function loadKnowledgeBase(): Promise<string> {
  if (cachedKnowledgeBase !== null) return cachedKnowledgeBase;
  try {
    cachedKnowledgeBase = await fs.readFile(config.knowledgeBasePath, 'utf8');
    return cachedKnowledgeBase;
  } catch (error) {
    console.error('Unable to load knowledge base:', error);
    return '';
  }
}

export function toModelMessages(messages: unknown): ModelMessage[] {
  if (!Array.isArray(messages) || !messages.length) {
    throw new Error('A user message is required');
  }

  const modelMessages: ModelMessage[] = messages.map((message) => {
    if (!message || typeof message !== 'object') {
      throw new Error('Invalid message');
    }
    const value = message as { role?: unknown; content?: unknown; parts?: unknown };
    if (value.role !== 'user' && value.role !== 'assistant') {
      throw new Error('Invalid message role');
    }
    let text = typeof value.content === 'string' ? value.content.trim() : '';
    if (!text && Array.isArray(value.parts)) {
      text = value.parts
        .filter(
          (part): part is { type: 'text'; text: string } =>
            Boolean(part) &&
            typeof part === 'object' &&
            (part as { type?: unknown }).type === 'text' &&
            typeof (part as { text?: unknown }).text === 'string',
        )
        .map((part) => part.text)
        .join('\n')
        .trim();
    }
    if (!text) throw new Error('Message content is required');
    return { role: value.role, content: text };
  });

  if (modelMessages.at(-1)?.role !== 'user') {
    throw new Error('The conversation must end with a user message');
  }
  // Omit the UI's welcome message before the first user turn and bound history length.
  const firstUserIndex = modelMessages.findIndex((message) => message.role === 'user');
  const sliced = modelMessages.slice(firstUserIndex);
  if (sliced.length > 20) {
    return sliced.slice(-20);
  }
  return sliced;
}

export async function createChatResponse(
  messages: unknown,
  token?: string,
  model: LanguageModel = google(config.geminiModel),
): Promise<Response> {
  const conversation = toModelMessages(messages);
  const knowledgeBase = await loadKnowledgeBase();
  const result = streamText({
    model,
    stopWhen: stepCountIs(4),
    system: `${SYSTEM_PROMPT}\n\nKnowledge base:\n${knowledgeBase}`,
    messages: conversation,
    tools: {
      searchProducts: tool({
        description: 'Search live store products by name, color, material, or category.',
        inputSchema: z.object({
          search: z.string().trim().min(1).max(100),
          categorySlug: z.string().trim().max(100).optional(),
        }),
        execute: async ({ search, categorySlug }) => {
          try {
            const result = await searchProducts({ search, categorySlug, pageSize: 5 });
            return result.products.length
              ? result
              : { message: `No products found for "${search}".` };
          } catch (error) {
            console.error('searchProducts failed:', error);
            return { error: 'Product search is temporarily unavailable.' };
          }
        },
      }),
      getOrderDetails: tool({
        description: 'Get an authenticated user order by its exact order ID.',
        inputSchema: z.object({ orderId: z.string().trim().min(1).max(100) }),
        execute: async ({ orderId }) => {
          if (!token) {
            return { error: 'Please sign in before checking order details.' };
          }
          try {
            return await getOrderDetails(orderId, token);
          } catch (error) {
            console.error('getOrderDetails failed:', error);
            return { error: 'Order details are unavailable or the order was not found.' };
          }
        },
      }),
      getCheckoutSummary: tool({
        description:
          'Show current cart items and merchandise subtotal before coupons and delivery. Direct the customer to /checkout for confirmation.',
        inputSchema: z.object({}),
        execute: async () => {
          if (!token) {
            return { error: 'Please sign in before placing an order.' };
          }
          try {
            return await getCheckoutData(token);
          } catch (error) {
            console.error('getCheckoutSummary failed:', error);
            return { error: 'Checkout details are temporarily unavailable.' };
          }
        },
      }),
    },
  });
  return result.toUIMessageStreamResponse();
}
