import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const api = process.env.INTERNAL_TRPC_URL || process.env.NEXT_PUBLIC_API_URL;
    const backendBase = (
      process.env.NEXT_PUBLIC_BACKEND_URL ||
      api?.replace(/\/trpc\/?$/, '') ||
      ''
    ).replace(/\/$/, '');

    if (!backendBase) {
      return NextResponse.json(
        { error: 'Webhook backend is not configured' },
        { status: 503 },
      );
    }

    const rawBody = await req.text();
    const svixId = req.headers.get('svix-id') || req.headers.get('webhook-id');
    const svixTimestamp =
      req.headers.get('svix-timestamp') || req.headers.get('webhook-timestamp');
    const svixSignature =
      req.headers.get('svix-signature') || req.headers.get('webhook-signature');

    const response = await fetch(`${backendBase}/api/webhooks/resend`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/json',
        ...(svixId ? { 'svix-id': svixId } : {}),
        ...(svixTimestamp ? { 'svix-timestamp': svixTimestamp } : {}),
        ...(svixSignature ? { 'svix-signature': svixSignature } : {}),
      },
      body: rawBody,
    });

    const data = await response.json().catch(() => ({ received: true }));
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json(
      { error: 'Webhook proxy error' },
      { status: 500 },
    );
  }
}
