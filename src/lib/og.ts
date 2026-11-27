export function resolveOgImageUrl(site: URL, ogImage?: string): string {
  const target = ogImage?.trim() || '/og-default.png';
  return new URL(target, site).toString();
}
