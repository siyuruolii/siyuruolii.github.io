import { describe, expect, it } from 'vitest';
import {
  estimateReadingTime,
  filterPublished,
  getAdjacentPosts,
  getAllTags,
  sortByDateDesc,
} from '../src/lib/content';

describe('filterPublished', () => {
  it('excludes entries marked as draft', () => {
    const entries = [
      { id: 'a', data: { draft: false } },
      { id: 'b', data: { draft: true } },
      { id: 'c', data: {} },
    ];
    expect(filterPublished(entries).map((e) => e.id)).toEqual(['a', 'c']);
  });
});

describe('sortByDateDesc', () => {
  it('sorts entries newest first without mutating the input', () => {
    const entries = [
      { id: 'old', data: { pubDate: new Date('2025-01-01') } },
      { id: 'newest', data: { pubDate: new Date('2026-03-15') } },
      { id: 'mid', data: { pubDate: new Date('2025-11-10') } },
    ];
    const snapshot = entries.map((e) => e.id);

    const sorted = sortByDateDesc(entries);

    expect(sorted.map((e) => e.id)).toEqual(['newest', 'mid', 'old']);
    expect(entries.map((e) => e.id)).toEqual(snapshot);
  });
});

describe('estimateReadingTime', () => {
  it('returns zero for empty content', () => {
    expect(estimateReadingTime('   \n\t  ')).toEqual({
      minutes: 0,
      words: 0,
      cjkChars: 0,
      latinWords: 0,
    });
  });

  it('counts mixed Chinese characters and Latin words accurately', () => {
    const text = '使用 Astro 6 构建静态博客，结合 Tailwind CSS v4 与 TypeScript。';
    const result = estimateReadingTime(text);

    expect(result.cjkChars).toBe(11);
    expect(result.latinWords).toBe(6);
    expect(result.words).toBe(17);
    expect(result.minutes).toBe(1);
  });

  it('scales reading minutes for longer CJK + Latin articles', () => {
    const longCjk = '中'.repeat(650);
    const longLatin = Array.from({ length: 220 }, (_, i) => `word${i}`).join(' ');
    const result = estimateReadingTime(`${longCjk} ${longLatin}`);

    // 650 / 300 + 220 / 200 = 2.166 + 1.1 = 3.266 -> ceil = 4
    expect(result.cjkChars).toBe(650);
    expect(result.latinWords).toBe(220);
    expect(result.minutes).toBe(4);
  });
});

describe('getAllTags', () => {
  it('aggregates tag counts and sorts by count desc then tag name', () => {
    const entries = [
      { id: '1', data: { tags: ['astro', 'typescript', 'css'] } },
      { id: '2', data: { tags: ['astro', 'vitest'] } },
      { id: '3', data: { tags: ['typescript', 'astro', ' '] } },
      { id: '4', data: {} },
    ];

    expect(getAllTags(entries)).toEqual([
      { tag: 'astro', count: 3 },
      { tag: 'typescript', count: 2 },
      { tag: 'css', count: 1 },
      { tag: 'vitest', count: 1 },
    ]);
  });
});

describe('getAdjacentPosts', () => {
  const posts = [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }];

  it('returns prev and next for a middle post', () => {
    expect(getAdjacentPosts(posts, 'p2')).toEqual({
      prev: { id: 'p1' },
      next: { id: 'p3' },
    });
  });

  it('returns null prev for first post and null next for last post', () => {
    expect(getAdjacentPosts(posts, 'p1')).toEqual({
      prev: null,
      next: { id: 'p2' },
    });
    expect(getAdjacentPosts(posts, 'p3')).toEqual({
      prev: { id: 'p2' },
      next: null,
    });
  });

  it('returns nulls when currentId is missing', () => {
    expect(getAdjacentPosts(posts, 'unknown')).toEqual({
      prev: null,
      next: null,
    });
  });
});
