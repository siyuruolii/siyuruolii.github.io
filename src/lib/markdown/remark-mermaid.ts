import type { RemarkPlugin } from '@astrojs/markdown-remark';
import { h } from 'hastscript';
import { visit } from 'unist-util-visit';

type MdastRoot = Parameters<Extract<ReturnType<RemarkPlugin>, (...args: never[]) => unknown>>[0];

/**
 * Remark plugin that converts ```mermaid fenced code blocks into safe
 * placeholder containers (`<div class="mermaid-block" data-mermaid-source="...">`)
 * before Expressive Code processes standard code blocks.
 */
export function remarkMermaid(): (tree: MdastRoot) => void {
  return (tree: MdastRoot) => {
    visit(tree, 'code', (node, index, parent) => {
      if (!parent || typeof index !== 'number') {
        return;
      }

      if (node.lang?.trim().toLowerCase() !== 'mermaid') {
        return;
      }

      const source = node.value ?? '';
      const container = h(
        'div.mermaid-block',
        { 'data-mermaid-source': source },
        [h('pre.mermaid-fallback', source)]
      );

      (parent.children as unknown[])[index] = {
        type: 'mermaidBlock',
        data: {
          hName: container.tagName,
          hProperties: container.properties,
          hChildren: container.children,
        },
      };
    });
  };
}
