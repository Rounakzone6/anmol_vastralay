import { NextRequest, NextResponse } from 'next/server';

const cookie = 'anmol_staff';
const MAX_BODY_BYTES = 10 * 1024 * 1024;
type Context = { params: Promise<{ procedure: string }> };

function resolveRequestOrigin(req: NextRequest): { origin: string; isHttps: boolean } {
  const host = req.headers.get('host');
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (
    req.nextUrl.hostname === 'localhost' &&
    host &&
    /^(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/.test(host)
  ) {
    const protocol = forwardedProto === 'https' ? 'https:' : req.nextUrl.protocol;
    return { origin: protocol + '//' + host, isHttps: protocol === 'https:' };
  }
  if (forwardedProto && forwardedHost) {
    const proto = forwardedProto === 'https' ? 'https:' : 'http:';
    return { origin: proto + '//' + forwardedHost, isHttps: proto === 'https:' };
  }
  return { origin: req.nextUrl.origin, isHttps: req.nextUrl.protocol === 'https:' };
}

async function relay(req: NextRequest, context: Context) {
  const { procedure } = await context.params;
  const post = req.method === 'POST';
  const { origin: expectedOrigin, isHttps } = resolveRequestOrigin(req);
  if (post && req.headers.get('origin') !== expectedOrigin) {
    return new Response('Origin mismatch', { status: 403 });
  }
  const options = {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    secure: isHttps || process.env.NODE_ENV === 'production',
  };
  if (post && procedure === 'logout') {
    const res = NextResponse.json({ success: true });
    res.cookies.set(cookie, '', { ...options, maxAge: 0 });
    return res;
  }
  if (!/^[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+(?:,[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)*$/.test(procedure)) {
    return new Response('Invalid procedure', { status: 400 });
  }
  let body: string | undefined;
  if (post) {
    body = await req.text();
    if (body.length > MAX_BODY_BYTES) {
      return new Response('Payload too large', { status: 413 });
    }
  }
  const api = process.env.INTERNAL_TRPC_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/trpc';
  const token = req.cookies.get(cookie)?.value;
  let upstream: Response;
  try {
    upstream = await fetch(api.replace(/\/$/, '') + '/' + procedure + req.nextUrl.search, {
      method: req.method,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: {
        ...(post ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body,
    });
  } catch {
    return new Response('Service unavailable', { status: 502 });
  }
  const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };
  if (!upstream.headers.get('content-type')?.includes('application/json')) {
    return new Response('Service unavailable', { status: 502 });
  }
  let payload: unknown;
  try {
    payload = await upstream.json();
  } catch {
    return new Response('Service unavailable', { status: 502 });
  }
  const results = (Array.isArray(payload) ? payload : [payload]) as Array<{
    result?: { data?: { token?: unknown; user?: { role?: string } } };
    error?: { data?: { code?: string; path?: string } };
  }>;
  let session: string | undefined;
  for (const [index, name] of procedure.split(',').entries()) {
    const data = results[index]?.result?.data;
    if (post && ['auth.verifyOtp', 'auth.googleAuth'].includes(name) && typeof data?.token === 'string') {
      if (['ADMIN', 'STAFF'].includes(data.user?.role ?? '')) session = data.token;
      delete data.token;
    }
  }
  const response = NextResponse.json(payload, { status: upstream.status, headers });
  if (session) response.cookies.set(cookie, session, { ...options, maxAge: 604800 });
  // A slow guest request may complete after sign-in. It has no session to clear.
  else if (token && results.some(entry => entry?.error?.data?.code === 'UNAUTHORIZED' && entry.error.data.path === 'auth.me')) {
    response.cookies.set(cookie, '', { ...options, maxAge: 0 });
  }
  return response;
}

export { relay as GET, relay as POST };
