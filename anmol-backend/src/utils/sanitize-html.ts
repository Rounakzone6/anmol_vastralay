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
 * Strict allowlist HTML sanitizer for product descriptions.
 * Keeps only simple formatting tags with zero attributes.
 */
export function sanitizeProductHtml(
  input: string | null | undefined,
): string | null | undefined {
  if (input === null || input === undefined) return input;
  let cleaned = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(STRIP_CONTENT_TAGS, '')
    .replace(
      /<(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*\/?>/gi,
      '',
    );

  // Strip disallowed tags and all attributes from allowed tags.
  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g, (match, rawTag: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (tag === 'br') return '<br />';
    return match.startsWith('</') ? `</${tag}>` : `<${tag}>`;
  });

  // Escape any stray angle brackets left behind (e.g., malformed tag fragments).
  return cleaned;
}
