import { NextRequest, NextResponse } from 'next/server';

const cookie = 'anmol_staff';
type Context = { params: Promise<{ procedure: string }> };

async function relay(req: NextRequest, context: Context) {
  const { procedure } = await context.params;
  const post = req.method === 'POST';
  // Next normalises 127.0.0.1 to localhost. Preserve the browser's exact loopback host and port.
  const host = req.headers.get('host');
  const expectedOrigin = req.nextUrl.hostname === 'localhost' && host &&
    /^(?:localhost|127\.0\.0\.1)(?::[0-9]+)?$/.test(host)
    ? req.nextUrl.protocol + '//' + host : req.nextUrl.origin;
  if (post && req.headers.get('origin') !== expectedOrigin) {
    return new Response('Origin mismatch', {status: 403});
  }
  const options = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: req.nextUrl.protocol === 'https:' };
  if (post && procedure === 'logout') {
    const res = NextResponse.json({success: true});
    res.cookies.set(cookie, '', {...options, maxAge: 0});
    return res;
  }
  if (!/^[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+(?:,[a-zA-Z0-9_]+\.[a-zA-Z0-9_]+)*$/.test(procedure)) {
    return new Response('Invalid procedure', {status: 400});
  }
  const api = process.env.INTERNAL_TRPC_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/trpc';
  const token = req.cookies.get(cookie)?.value;
  const upstream = await fetch(api.replace(/\/$/, '') + '/' + procedure + req.nextUrl.search, {
    method: req.method, cache: 'no-store', redirect: 'error',
    headers: { 'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {}) },
    body: post ? await req.text() : undefined,
  });
  const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };
  if (!upstream.headers.get('content-type')?.includes('application/json')) {
    return new Response('Service unavailable', {status: 502});
  }
  const payload = await upstream.json();
  const results = Array.isArray(payload) ? payload : [payload];
  let session: string | undefined;
  for (const [index, name] of procedure.split(',').entries()) {
    const data = results[index]?.result?.data;
    if (post && ['auth.verifyOtp', 'auth.googleAuth'].includes(name) && typeof data?.token === 'string') {
      if (['ADMIN', 'STAFF'].includes(data.user?.role)) session = data.token;
      delete data.token;
    }
  }
  const response = NextResponse.json(payload, { status: upstream.status, headers });
  if (session) response.cookies.set(cookie, session, { ...options, maxAge: 604800 });
  // A slow guest request may complete after sign-in. It has no session to clear.
  else if (token && results.some(entry => entry?.error?.data?.code === 'UNAUTHORIZED' && entry.error.data.path === 'auth.me')) {
    response.cookies.set(cookie, '', {...options, maxAge: 0});
  }
  return response;
}

export { relay as GET, relay as POST };
