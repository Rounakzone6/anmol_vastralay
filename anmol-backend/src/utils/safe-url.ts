import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeLinkUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  return isSafeHttpUrl(raw);
}

function isBlockedIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const parts = address.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local
    if (normalized.startsWith('fe80:')) return true; // link-local
    if (normalized.startsWith('::ffff:')) {
      return isBlockedIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

export async function assertSafeRemoteUrl(
  rawUrl: string,
  allowedHosts: readonly string[],
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid remote URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS media URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials in remote URL are not allowed');
  }

  const host = parsed.hostname.toLowerCase();
  const hostAllowed = allowedHosts.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
  if (!hostAllowed) {
    throw new Error(`Remote host not allowed: ${host}`);
  }

  if (isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Blocked remote IP address');
    }
    return parsed;
  }

  const records = await lookup(host, { all: true, verbatim: true });
  if (!records.length || records.some((r) => isBlockedIp(r.address))) {
    throw new Error('Remote host resolves to a blocked IP address');
  }

  return parsed;
}

export async function fetchBoundedRemoteBuffer(
  rawUrl: string,
  options: {
    allowedHosts: readonly string[];
    allowedMimePrefixes: readonly string[];
    maxBytes?: number;
    timeoutMs?: number;
  },
): Promise<{ buffer: Buffer; mimeType: string }> {
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const safeUrl = await assertSafeRemoteUrl(rawUrl, options.allowedHosts);

  const response = await fetch(safeUrl, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Remote media fetch failed with status ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (
    !options.allowedMimePrefixes.some((prefix) =>
      contentType.startsWith(prefix),
    ) ||
    contentType === 'image/svg+xml'
  ) {
    throw new Error(`Unsupported remote media type: ${contentType || 'unknown'}`);
  }

  const contentLength = Number(response.headers.get('content-length') || '0');
  if (contentLength > maxBytes) {
    throw new Error('Remote media exceeds maximum allowed size');
  }

  if (!response.body) {
    throw new Error('Remote media body is empty');
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error('Remote media exceeds maximum allowed size');
    }
    chunks.push(value);
  }

  return {
    buffer: Buffer.concat(chunks, total),
    mimeType: contentType,
  };
}
