import type { CollectionEntry } from 'astro:content';

export interface ReadingTimeResult {
  minutes: number;
  words: number;
  cjkChars: number;
  latinWords: number;
}

export interface TagCount {
  tag: string;
  count: number;
}

export function filterPublished<T extends { data: { draft?: boolean } }>(entries: readonly T[]): T[] {
  return entries.filter((entry) => !entry.data.draft);
}

export function sortByDateDesc<T extends { data: { pubDate: Date } }>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
}

const CJK_CHAR_RE = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g;
const LATIN_WORD_RE = /[A-Za-z0-9_'-]+/g;

/**
 * Estimates reading time for mixed CJK and Latin content.
 * Uses 300 CJK chars/min and 200 Latin words/min.
 */
export function estimateReadingTime(text: string): ReadingTimeResult {
  const cleaned = text.trim();
  if (!cleaned) {
    return { minutes: 0, words: 0, cjkChars: 0, latinWords: 0 };
  }

  const cjkMatches = cleaned.match(CJK_CHAR_RE);
  const cjkChars = cjkMatches ? cjkMatches.length : 0;

  const withoutCjk = cleaned.replace(CJK_CHAR_RE, ' ');
  const latinMatches = withoutCjk.match(LATIN_WORD_RE);
  const latinWords = latinMatches ? latinMatches.length : 0;

  const words = cjkChars + latinWords;
  const minutes = words === 0 ? 0 : Math.max(1, Math.ceil(cjkChars / 300 + latinWords / 200));

  return { minutes, words, cjkChars, latinWords };
}

export function getAllTags<T extends { data: { tags?: string[] } }>(entries: readonly T[]): TagCount[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const tags = entry.data.tags ?? [];
    for (const rawTag of tags) {
      const tag = rawTag.trim();
      if (!tag) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-CN'));
}

/**
 * Given entries ordered newest-first, returns adjacent entries for currentId:
 * `prev` is the previous item in the list (newer), `next` is the next item (older).
 */
export function getAdjacentPosts<T extends { id: string }>(
  entries: readonly T[],
  currentId: string
): { prev: T | null; next: T | null } {
  const index = entries.findIndex((entry) => entry.id === currentId);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? entries[index - 1] : null,
    next: index < entries.length - 1 ? entries[index + 1] : null,
  };
}

export async function getPublishedPosts(): Promise<CollectionEntry<'posts'>[]> {
  const { getCollection } = await import('astro:content');
  const posts = await getCollection('posts');
  return sortByDateDesc(filterPublished(posts));
}

export async function getPublishedNotes(): Promise<CollectionEntry<'notes'>[]> {
  const { getCollection } = await import('astro:content');
  const notes = await getCollection('notes');
  return sortByDateDesc(filterPublished(notes));
}

export async function getProjects(): Promise<CollectionEntry<'projects'>[]> {
  const { getCollection } = await import('astro:content');
  const projects = await getCollection('projects');
  return [...projects].sort((a, b) => a.data.order - b.data.order);
}
