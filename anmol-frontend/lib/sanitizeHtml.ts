const ALLOWED_TAGS = new Set([
  'p',
  'ul',
  'ol',
  'li',
  'strong',
  'b',
  'em',
  'i',
  'h3',
  'h4',
  'br',
]);

const STRIP_CONTENT_TAGS =
  /<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

/**
 * Strict allowlist sanitizer for product description HTML rendered on the storefront.
 * Strips dangerous elements, comments, disallowed tags, and all attributes.
 */
export function sanitizeHtml(input: string): string {
  if (!input) return '';
  return input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(STRIP_CONTENT_TAGS, '')
    .replace(
      /<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*\/?>/gi,
      '',
    )
    .replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g, (match, rawTag: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return '';
      if (tag === 'br') return '<br />';
      return match.startsWith('</') ? `</${tag}>` : `<${tag}>`;
    });
}

export function sanitizeHref(raw: string | null | undefined, fallback = '/collections'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return fallback;
  }
  return fallback;
}
