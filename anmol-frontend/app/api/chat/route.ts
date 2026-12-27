import { NextRequest } from 'next/server';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';

export const maxDuration = 30;
const MAX_CHAT_BODY_BYTES = 64 * 1024;

export async function POST(req: NextRequest) {
  const host = req.headers.get('host');
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const origin =
    req.nextUrl.hostname === 'localhost' && host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
      ? (forwardedProto === 'https' ? 'https:' : req.nextUrl.protocol) + '//' + host
      : forwardedProto && forwardedHost
        ? (forwardedProto === 'https' ? 'https:' : 'http:') + '//' + forwardedHost
        : req.nextUrl.origin;
  if (req.headers.get('origin') !== origin) {
    console.warn('[chat proxy] Origin mismatch', {
      received: req.headers.get('origin'),
      expected: origin,
    });
    return new Response('Origin mismatch', { status: 403 });
  }
  const token = req.cookies.get('anmol_shop')?.value;
  const api = process.env.INTERNAL_TRPC_URL || process.env.NEXT_PUBLIC_API_URL;
  const backend = (process.env.NEXT_PUBLIC_BACKEND_URL || api?.replace(/\/trpc\/?$/, '') || 'http://localhost:3001').replace(/\/$/, '');
  try {
    const raw = await req.text();
    if (raw.length > MAX_CHAT_BODY_BYTES) return new Response('Message too large', { status: 413 });
    let parsed: any = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }
    const messages = parsed?.messages;
    if (!Array.isArray(messages) || messages.at(-1)?.role !== 'user') return new Response('Message required', { status: 400 });
    const response = await fetch(backend + '/chat/message', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify({ messages: messages.slice(-1) }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) {
      console.error('[chat proxy] Upstream error', { status: response.status });
      if (response.status === 429) {
        return new Response('Too many messages sent. Please wait a minute and try again.', { status: 429 });
      }
      if (response.status === 400) {
        const errBody = await response.json().catch(() => null);
        const msg =
          typeof errBody?.message === 'string' && errBody.message.length <= 200
            ? errBody.message
            : 'Invalid message. Please keep it under 500 characters.';
        return new Response(msg, { status: 400 });
      }
      return new Response('Unable to answer right now. Please retry.', { status: response.status });
    }
    const { reply } = await response.json();
    if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply');
    const stream = createUIMessageStream({
      execute({ writer }) {
        const id = crypto.randomUUID();
        writer.write({ type: 'text-start', id });
        writer.write({ type: 'text-delta', id, delta: reply });
        writer.write({ type: 'text-end', id });
      }
    });
    return createUIMessageStreamResponse({ stream });
  } catch (err) {
    console.error('[chat proxy] Request failed', {
      name: err instanceof Error ? err.name : 'UnknownError',
      message: err instanceof Error ? err.message : String(err),
    });
    return new Response('Chat is temporarily unavailable. Please try again.', { status: 503 });
  }
}
