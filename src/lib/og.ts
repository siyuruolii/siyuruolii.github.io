/**
 * Resolves an Open Graph image path or URL against the site origin,
 * falling back to `/og-default.png` when omitted, blank, or invalid.
 */
export function resolveOgImageUrl(site: URL, ogImage?: string): string {
  const fallback = new URL('/og-default.png', site).toString();
  const trimmed = ogImage?.trim();
  if (!trimmed) {
    return fallback;
  }
  try {
    return new URL(trimmed, site).toString();
  } catch {
    return fallback;
  }
}
