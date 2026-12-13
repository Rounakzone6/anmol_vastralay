import { NextRequest } from 'next/server';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  if (req.headers.get('origin') !== req.nextUrl.origin) return new Response('Origin mismatch', { status: 403 });
  const token = req.cookies.get('anmol_shop')?.value;
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';
  try {
    const { messages } = await req.json();
    if (!Array.isArray(messages) || !messages.length) return new Response('Message required', {status: 400});
    const response = await fetch(backend + '/chat/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token ? 'Bearer ' + token : '' },
      body: JSON.stringify({ messages: messages.slice(-1) }),
      signal: AbortSignal.timeout(25000),
    });
    if (!response.ok) return new Response('Unable to answer right now. Please retry.', { status: response.status });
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
    return createUIMessageStreamResponse({stream});
  } catch {
    return new Response('Chat is temporarily unavailable. Please try again.', {status: 503});
  }
}
