import type { GiscusConfig } from '../site.config';

/**
 * Returns true only when Giscus is explicitly enabled and all required
 * repository identifiers (`repo`, `repoId`, `categoryId`) are non-empty.
 */
export function isGiscusConfigured(giscus?: Partial<GiscusConfig> | null): boolean {
  if (!giscus?.enabled) {
    return false;
  }
  return Boolean(
    giscus.repo?.trim() &&
      giscus.repoId?.trim() &&
      giscus.categoryId?.trim()
  );
}
