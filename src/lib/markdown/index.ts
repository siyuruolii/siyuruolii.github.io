import type { RehypePlugins, RemarkPlugins } from 'astro';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { remarkCallout } from './remark-callout';
import { remarkMermaid } from './remark-mermaid';

export const remarkPlugins: RemarkPlugins = [remarkMermaid, remarkCallout, remarkMath];
export const rehypePlugins: RehypePlugins = [rehypeKatex];

export { remarkCallout, remarkMermaid };
