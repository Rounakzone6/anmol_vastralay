import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { createChatResponse } from './assistant.js';

const MAX_BODY_BYTES = 64 * 1024;

function writeJson(res: http.ServerResponse, status: number, body: object) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.from(chunk);
    total += buf.byteLength;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Payload too large');
      (err as Error & { statusCode?: number }).statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return JSON.parse(Buffer.concat(chunks, total).toString('utf8'));
}

const server = http.createServer(async (req, res) => {
  const abortController = new AbortController();
  req.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (req.method === 'GET' && pathname === '/') {
      return writeJson(res, 200, {
        service: 'anmol-ai-service',
        status: 'ok',
        endpoints: {
          health: 'GET /health',
          chat: 'POST /chat',
        },
      });
    }
    if (req.method === 'GET' && pathname === '/health') {
      return writeJson(res, 200, { status: 'ok', service: 'ai-service' });
    }
    if (req.method !== 'POST' || pathname !== '/chat') {
      return writeJson(res, 404, { error: 'Not found' });
    }

    const internalToken = config.internalToken;
    const providedToken = String(req.headers['x-ai-service-token'] || '');
    if (process.env.NODE_ENV === 'production' || internalToken) {
      if (!internalToken || !safeTokenMatch(providedToken, internalToken)) {
        return writeJson(res, 401, {
          error: 'Unauthorized: Valid internal token required',
        });
      }
    }

    const body = (await readJson(req)) as { messages?: unknown };
    const authHeader = req.headers.authorization || '';
    const userToken = /^bearer\s+/i.test(authHeader)
      ? authHeader.replace(/^bearer\s+/i, '').trim()
      : undefined;
    const response = await createChatResponse(body.messages, userToken);
    const contentType = response.headers.get('content-type') || 'text/plain; charset=utf-8';
    res.writeHead(response.status, {
      'content-type': contentType,
      'cache-control': 'no-store',
    });
    if (!response.body) return res.end();

    const reader = response.body.getReader();
    while (!abortController.signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) break;
      res.write(Buffer.from(chunk.value));
    }
    if (abortController.signal.aborted) {
      await reader.cancel().catch(() => {});
    }
    res.end();
  } catch (error) {
    console.error('AI service request failed:', error);
    const statusCode =
      (error as { statusCode?: number })?.statusCode ??
      (error instanceof SyntaxError ? 400 : 500);
    if (!res.headersSent) {
      writeJson(res, statusCode, {
        error:
          statusCode === 413
            ? 'Payload too large'
            : statusCode === 400
              ? 'Invalid AI request'
              : 'Internal AI service error',
      });
    } else {
      res.end();
    }
  }
});

if (process.env.NODE_ENV === 'production' && !config.internalToken) {
  console.error(
    'FATAL: AI_SERVICE_INTERNAL_TOKEN is mandatory in production. Shutting down.',
  );
  process.exit(1);
}

server.listen(config.port, () => {
  console.log(`AI service listening on http://localhost:${config.port}`);
});
