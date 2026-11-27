import { describe, expect, it } from 'vitest';
import { isGiscusConfigured } from '../src/lib/giscus';
import { resolveOgImageUrl } from '../src/lib/og';
import type { GiscusConfig } from '../src/site.config';

describe('resolveOgImageUrl', () => {
  const site = new URL('https://example.com');

  it('falls back to /og-default.png when ogImage is undefined or blank', () => {
    expect(resolveOgImageUrl(site)).toBe('https://example.com/og-default.png');
    expect(resolveOgImageUrl(site, '')).toBe('https://example.com/og-default.png');
    expect(resolveOgImageUrl(site, '   \t\n  ')).toBe('https://example.com/og-default.png');
  });

  it('resolves root-relative and relative paths against the site origin', () => {
    expect(resolveOgImageUrl(site, '/images/cover.png')).toBe(
      'https://example.com/images/cover.png'
    );
    expect(resolveOgImageUrl(site, 'assets/post.jpg')).toBe(
      'https://example.com/assets/post.jpg'
    );
  });

  it('preserves absolute https URLs', () => {
    expect(resolveOgImageUrl(site, 'https://cdn.example.com/og/hello.png')).toBe(
      'https://cdn.example.com/og/hello.png'
    );
  });
});

describe('isGiscusConfigured', () => {
  const validConfig: GiscusConfig = {
    enabled: true,
    repo: 'lin/blog',
    repoId: 'R_kgDO123456',
    category: 'Announcements',
    categoryId: 'DIC_kwDO123456',
    mapping: 'pathname',
    lang: 'zh-CN',
  };

  it('returns false when disabled even if all fields are present', () => {
    expect(isGiscusConfigured({ ...validConfig, enabled: false })).toBe(false);
    expect(isGiscusConfigured(undefined)).toBe(false);
    expect(isGiscusConfigured(null)).toBe(false);
  });

  it('returns false when required repository fields are missing or whitespace', () => {
    expect(isGiscusConfigured({ ...validConfig, repo: '' })).toBe(false);
    expect(isGiscusConfigured({ ...validConfig, repoId: '   ' })).toBe(false);
    expect(isGiscusConfigured({ ...validConfig, categoryId: '' })).toBe(false);
  });

  it('returns true when enabled and repo, repoId, and categoryId are configured', () => {
    expect(isGiscusConfigured(validConfig)).toBe(true);
  });
});
