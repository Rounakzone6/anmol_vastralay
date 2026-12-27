// Only storefront destinations should be reachable through a sign-in link.
export function authRedirect(search: string) {
  const path = new URLSearchParams(search).get('redirect');
  if (!path || !/^\/[a-z]/.test(path) || path.includes('\\')) return '/';
  const url = new URL(path, 'https://store.invalid');
  if (url.origin !== 'https://store.invalid' ||
      !/^\/(checkout|cart|membership|profile|wishlist|orders(?:\/[^/]+)?|product\/[^/]+)$/.test(url.pathname)) return '/';
  return url.pathname + url.search + url.hash;
}
