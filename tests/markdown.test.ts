import { describe, expect, it } from 'vitest';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { remarkCallout } from '../src/lib/markdown/remark-callout';
import { remarkMermaid } from '../src/lib/markdown/remark-mermaid';
import { rehypePlugins, remarkPlugins } from '../src/lib/markdown/index';
import { expressiveCodeConfig } from '../src/lib/markdown/ec';

type MdastRoot = Parameters<ReturnType<typeof remarkMermaid>>[0];

interface TestNode {
  type: string;
  value?: string;
  lang?: string | null;
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
    hChildren?: Array<{
      type: string;
      tagName?: string;
      properties?: Record<string, unknown>;
      children?: Array<{ type: string; value?: string; tagName?: string }>;
    }>;
  };
  children?: TestNode[];
}

function asRoot(tree: TestNode): MdastRoot {
  return tree as unknown as MdastRoot;
}

describe('remarkMermaid', () => {
  const runMermaid = remarkMermaid();

  it('transforms mermaid code blocks into mermaid-block hast containers', () => {
    const diagram = 'graph TD\n  A[开始] --> B[结束]';
    const tree: TestNode = {
      type: 'root',
      children: [{ type: 'code', lang: 'mermaid', value: diagram }],
    };

    runMermaid(asRoot(tree));

    const node = tree.children?.[0];
    expect(node?.type).toBe('mermaidBlock');
    expect(node?.data?.hName).toBe('div');
    expect(node?.data?.hProperties?.className).toEqual(['mermaid-block']);
    expect(node?.data?.hProperties?.dataMermaidSource).toBe(diagram);

    const pre = node?.data?.hChildren?.[0];
    expect(pre?.tagName).toBe('pre');
    expect(pre?.properties?.className).toEqual(['mermaid-fallback']);
    expect(pre?.children?.[0]).toEqual({ type: 'text', value: diagram });
  });

  it('keeps potentially dangerous HTML/XSS payloads as escaped text/attribute values without raw html nodes', () => {
    const xssPayload = 'graph LR\n  A["<script>alert(\\"xss\\")</script>"] --> B';
    const tree: TestNode = {
      type: 'root',
      children: [{ type: 'code', lang: 'mermaid', value: xssPayload }],
    };

    runMermaid(asRoot(tree));

    const node = tree.children?.[0];
    expect(node?.type).not.toBe('html');
    expect(node?.data?.hProperties?.dataMermaidSource).toBe(xssPayload);

    const preChild = node?.data?.hChildren?.[0]?.children?.[0];
    expect(preChild?.type).toBe('text');
    expect(preChild?.value).toBe(xssPayload);
  });

  it('leaves non-mermaid code blocks untouched', () => {
    const tsNode: TestNode = { type: 'code', lang: 'ts', value: 'const x = 1;' };
    const plainNode: TestNode = { type: 'code', lang: null, value: 'plain text' };
    const tree: TestNode = {
      type: 'root',
      children: [tsNode, plainNode],
    };

    runMermaid(asRoot(tree));

    expect(tree.children?.[0]).toBe(tsNode);
    expect(tree.children?.[0]?.type).toBe('code');
    expect(tree.children?.[1]).toBe(plainNode);
    expect(tree.children?.[1]?.type).toBe('code');
  });
});

describe('remarkCallout', () => {
  const runCallout = remarkCallout();

  it.each([
    ['NOTE', 'note', '提示'],
    ['tip', 'tip', '技巧'],
    ['Important', 'important', '重要'],
    ['WARNING', 'warning', '警告'],
    ['caution', 'caution', '注意'],
  ])('transforms [!%s] blockquote into aside.callout-%s with default title "%s"', (marker, expectedType, expectedLabel) => {
    const tree: TestNode = {
      type: 'root',
      children: [
        {
          type: 'blockquote',
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', value: `[!${marker}]\n这是正文内容 ` },
                { type: 'strong', children: [{ type: 'text', value: '加粗' }] },
              ],
            },
          ],
        },
      ],
    };

    runCallout(asRoot(tree));

    const aside = tree.children?.[0];
    expect(aside?.type).toBe('callout');
    expect(aside?.data?.hName).toBe('aside');
    expect(aside?.data?.hProperties?.className).toEqual(['callout', `callout-${expectedType}`]);

    const titleNode = aside?.children?.[0];
    expect(titleNode?.data?.hName).toBe('div');
    expect(titleNode?.data?.hProperties?.className).toEqual(['callout-title']);
    expect(titleNode?.data?.hChildren?.[0]?.tagName).toBe('svg');
    expect(titleNode?.data?.hChildren?.[1]).toEqual({
      type: 'element',
      tagName: 'span',
      properties: {},
      children: [{ type: 'text', value: expectedLabel }],
    });

    const bodyNode = aside?.children?.[1];
    expect(bodyNode?.data?.hName).toBe('div');
    expect(bodyNode?.data?.hProperties?.className).toEqual(['callout-body']);
    expect(bodyNode?.children?.[0]?.type).toBe('paragraph');
    expect(bodyNode?.children?.[0]?.children).toEqual([
      { type: 'text', value: '这是正文内容 ' },
      { type: 'strong', children: [{ type: 'text', value: '加粗' }] },
    ]);
  });

  it('supports custom titles after [!TYPE] and safely stores them as text nodes', () => {
    const customTitle = '自定义标题 <script>alert(1)</script>';
    const tree: TestNode = {
      type: 'root',
      children: [
        {
          type: 'blockquote',
          children: [
            {
              type: 'paragraph',
              children: [{ type: 'text', value: `[!TIP] ${customTitle}` }],
            },
            {
              type: 'paragraph',
              children: [{ type: 'text', value: '第二段正文' }],
            },
          ],
        },
      ],
    };

    runCallout(asRoot(tree));

    const aside = tree.children?.[0];
    const titleNode = aside?.children?.[0];
    expect(titleNode?.data?.hChildren?.[1]).toEqual({
      type: 'element',
      tagName: 'span',
      properties: {},
      children: [{ type: 'text', value: customTitle }],
    });

    const bodyNode = aside?.children?.[1];
    expect(bodyNode?.children).toHaveLength(1);
    expect(bodyNode?.children?.[0]?.children?.[0]?.value).toBe('第二段正文');
  });

  it('leaves normal blockquotes untouched', () => {
    const normalQuote: TestNode = {
      type: 'blockquote',
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', value: '这是一段普通的引用，中间提到 [!NOTE] 不应转换。' }],
        },
      ],
    };
    const tree: TestNode = {
      type: 'root',
      children: [normalQuote],
    };

    runCallout(asRoot(tree));

    expect(tree.children?.[0]).toBe(normalQuote);
    expect(tree.children?.[0]?.type).toBe('blockquote');
  });
});

describe('markdown pipeline exports', () => {
  it('exports remarkPlugins, rehypePlugins, and expressiveCodeConfig', () => {
    expect(remarkPlugins).toHaveLength(3);
    expect(remarkPlugins[0]).toBe(remarkMermaid);
    expect(remarkPlugins[1]).toBe(remarkCallout);
    expect(rehypePlugins).toHaveLength(1);
    expect(expressiveCodeConfig.themes).toEqual(['github-light', 'github-dark-dimmed']);
    expect(expressiveCodeConfig.styleOverrides?.borderRadius).toBe('0.5rem');
  });

  it('renders mermaid (with XSS escaping), callouts, and KaTeX math end-to-end through Astro markdown processor', async () => {
    const processor = await createMarkdownProcessor({
      remarkPlugins,
      rehypePlugins,
    });

    const md = [
      '```mermaid',
      'graph TD',
      '  A["<script>alert(1)</script>"] --> B',
      '```',
      '',
      '> [!WARNING] 危险操作',
      '> 包含 **Markdown** 和行内代码 `rm -rf`。',
      '',
      '$$E = mc^2$$',
    ].join('\n');

    const { code } = await processor.render(md);

    expect(code).toContain('<div class="mermaid-block"');
    expect(code).toContain('data-mermaid-source="graph TD\n  A[&#x22;');
    expect(code).toContain(
      '<pre class="mermaid-fallback">graph TD\n  A["&#x3C;script>alert(1)&#x3C;/script>"] --> B</pre>'
    );
    expect(code).toContain('<aside class="callout callout-warning">');
    expect(code).toContain('<div class="callout-title">');
    expect(code).toContain('<span>危险操作</span>');
    expect(code).toContain('<div class="callout-body">');
    expect(code).toContain('<strong>Markdown</strong>');
    expect(code).toContain('katex');
  });

  it('preserves whitespace before inline emphasis in callout custom titles', async () => {
    const processor = await createMarkdownProcessor({
      remarkPlugins,
      rehypePlugins,
    });

    const md = '> [!NOTE] Custom *Title*\n> Body';
    const { code } = await processor.render(md);

    expect(code).toContain('<aside class="callout callout-note">');
    expect(code).toContain('<span>Custom Title</span>');
    expect(code).toContain('<div class="callout-body"><p>Body</p></div>');
  });
});
