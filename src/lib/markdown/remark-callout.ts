import type { RemarkPlugin } from '@astrojs/markdown-remark';
import { h, s } from 'hastscript';
import { visit } from 'unist-util-visit';

type MdastRoot = Parameters<Extract<ReturnType<RemarkPlugin>, (...args: never[]) => unknown>>[0];
type CalloutType = 'note' | 'tip' | 'important' | 'warning' | 'caution';

interface InlineNodeLike {
  type: string;
  value?: string;
  children?: InlineNodeLike[];
}

const CALLOUT_LABELS: Record<CalloutType, string> = {
  note: '提示',
  tip: '技巧',
  important: '重要',
  warning: '警告',
  caution: '注意',
};

const CALLOUT_PREFIX_RE =
  /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\r\n]*))?(?:\r?\n([\s\S]*))?$/i;

function createCalloutIcon(type: CalloutType) {
  const baseAttrs = {
    class: 'callout-icon',
    viewBox: '0 0 24 24',
    width: '18',
    height: '18',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  };

  switch (type) {
    case 'note':
      return s('svg', baseAttrs, [
        s('circle', { cx: '12', cy: '12', r: '10' }),
        s('path', { d: 'M12 16v-4' }),
        s('path', { d: 'M12 8h.01' }),
      ]);
    case 'tip':
      return s('svg', baseAttrs, [
        s('path', {
          d: 'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5',
        }),
        s('path', { d: 'M9 18h6' }),
        s('path', { d: 'M10 22h4' }),
      ]);
    case 'important':
      return s('svg', baseAttrs, [
        s('path', {
          d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
        }),
        s('path', { d: 'M12 7v4' }),
        s('path', { d: 'M12 15h.01' }),
      ]);
    case 'warning':
      return s('svg', baseAttrs, [
        s('path', {
          d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
        }),
        s('path', { d: 'M12 9v4' }),
        s('path', { d: 'M12 17h.01' }),
      ]);
    case 'caution':
      return s('svg', baseAttrs, [
        s('polygon', {
          points: '7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2',
        }),
        s('path', { d: 'M12 8v4' }),
        s('path', { d: 'M12 16h.01' }),
      ]);
  }
}

function extractInlineText(node: InlineNodeLike): string {
  if (typeof node.value === 'string') {
    return node.value;
  }
  if (Array.isArray(node.children)) {
    return node.children.map(extractInlineText).join('');
  }
  return '';
}

/**
 * Remark plugin that transforms Obsidian/GitHub-style blockquotes
 * (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`)
 * into semantic `<aside class="callout callout-<type>">` elements while
 * keeping Markdown AST body nodes intact without raw HTML string injection.
 */
export function remarkCallout(): (tree: MdastRoot) => void {
  return (tree: MdastRoot) => {
    visit(tree, 'blockquote', (node, index, parent) => {
      if (!parent || typeof index !== 'number') {
        return;
      }

      const blockChildren = node.children ?? [];
      const firstBlock = blockChildren[0];
      if (!firstBlock || firstBlock.type !== 'paragraph' || !Array.isArray(firstBlock.children)) {
        return;
      }

      const firstInline = firstBlock.children[0];
      if (!firstInline || firstInline.type !== 'text' || typeof firstInline.value !== 'string') {
        return;
      }

      const match = firstInline.value.match(CALLOUT_PREFIX_RE);
      if (!match) {
        return;
      }

      const type = match[1].toLowerCase() as CalloutType;
      const rawCustomTitlePart = match[2] ?? '';
      const restInFirstText = match[3];
      const hasNewlineInFirstText = restInFirstText !== undefined;

      let customTitle = rawCustomTitlePart.trim();
      const remainingInlineNodes: typeof firstBlock.children = [];

      if (hasNewlineInFirstText) {
        if (restInFirstText.length > 0) {
          remainingInlineNodes.push({ ...firstInline, value: restInFirstText });
        }
        remainingInlineNodes.push(...firstBlock.children.slice(1));
      } else {
        // The first line can span multiple inline nodes (e.g. `> [!NOTE] Custom *Title*\n> Body`)
        let foundLineBreak = false;
        const extraTitleParts: string[] = [];

        for (const child of firstBlock.children.slice(1)) {
          if (foundLineBreak) {
            remainingInlineNodes.push(child);
            continue;
          }

          if (child.type === 'break') {
            foundLineBreak = true;
            continue;
          }

          if (child.type === 'text' && typeof child.value === 'string') {
            const nlIndex = child.value.search(/\r?\n/);
            if (nlIndex !== -1) {
              extraTitleParts.push(child.value.slice(0, nlIndex));
              const afterNl = child.value.slice(nlIndex).replace(/^\r?\n/, '');
              if (afterNl.length > 0) {
                remainingInlineNodes.push({ ...child, value: afterNl });
              }
              foundLineBreak = true;
              continue;
            }
          }

          extraTitleParts.push(extractInlineText(child as InlineNodeLike));
        }

        if (extraTitleParts.length > 0) {
          customTitle = [rawCustomTitlePart, ...extraTitleParts].join('').trim();
        }
      }

      // Drop a leading hard break if the first line ended with two trailing spaces
      while (remainingInlineNodes[0]?.type === 'break') {
        remainingInlineNodes.shift();
      }

      const bodyChildren = [];
      if (remainingInlineNodes.length > 0) {
        bodyChildren.push({
          ...firstBlock,
          children: remainingInlineNodes,
        });
      }
      bodyChildren.push(...blockChildren.slice(1));

      const displayTitle = customTitle.length > 0 ? customTitle : CALLOUT_LABELS[type];

      const titleNode = {
        type: 'calloutTitle',
        data: {
          hName: 'div',
          hProperties: { className: ['callout-title'] },
          hChildren: [createCalloutIcon(type), h('span', displayTitle)],
        },
      };

      const bodyNode = {
        type: 'calloutBody',
        data: {
          hName: 'div',
          hProperties: { className: ['callout-body'] },
        },
        children: bodyChildren,
      };

      (parent.children as unknown[])[index] = {
        type: 'callout',
        data: {
          hName: 'aside',
          hProperties: { className: ['callout', `callout-${type}`] },
        },
        children: bodyChildren.length > 0 ? [titleNode, bodyNode] : [titleNode],
      };
    });
  };
}
