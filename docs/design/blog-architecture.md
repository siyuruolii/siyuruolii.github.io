# 博客系统架构与模块接缝设计

## 1. 目录与所有权边界

```text
src/
├── site.config.ts               # 全站单一配置源（站点元数据、导航、社交链接、Giscus 开关）
├── content.config.ts            # Astro 6 Content Layer Schema（posts / notes / projects）
├── content/
│   ├── posts/                   # 博客长文（.md / .mdx）
│   ├── notes/                   # 轻量化短记 / TIL（.md / .mdx）
│   └── projects.json            # 项目展示清单
├── lib/
│   ├── content.ts               # 纯函数（过滤/排序/字数与阅读时间/标签聚合/上下篇）与集合查询封装
│   ├── og.ts                    # OG 图片 URL 解析与默认图回退
│   └── markdown/
│       ├── index.ts             # 汇总导出 remarkPlugins / rehypePlugins
│       └── ec.ts                # Expressive Code 主题与选择器配置
├── styles/
│   ├── global.css               # Tailwind v4 入口、主题变量、dark custom-variant
│   └── prose.css                # 排版与公式/图表/代码块细节样式
├── layouts/
│   └── BaseLayout.astro         # HTML 骨架、anti-FOUC 脚本、SEO/OG Meta、Header/Footer/Modal/Hydrator
├── components/
│   ├── Header.astro             # 顶部吸顶模糊导航、Search 触发器、ThemeToggle
│   ├── Footer.astro             # 版权、RSS、社媒链接
│   ├── ThemeToggle.astro        # light / dark / system 切换与 localStorage 同步
│   ├── ProjectCard.astro        # 项目卡片组件
│   ├── SearchModal.astro        # Pagefind 搜索弹层（接缝桩 → Slice 4 实现）
│   ├── MermaidHydrator.astro    # Mermaid 客户端按需渲染器（接缝桩 → Slice 2/3 实现）
│   └── GiscusComments.astro     # Giscus 评论挂载器（接缝桩 → Slice 4 实现）
└── pages/
    ├── index.astro              # Prototype B 首页
    ├── projects.astro           # 全部项目页
    ├── about.astro              # 关于与 Now 页
    └── 404.astro                # 404 页
```

## 2. 核心数据形状

- **`posts` 集合**（`glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' })`）：
  - `title: string`
  - `description: string`
  - `pubDate: Date`（`z.coerce.date()`）
  - `updatedDate?: Date`（`z.coerce.date().optional()`）
  - `tags: string[]`（默认 `[]`）
  - `draft: boolean`（默认 `false`）
  - `featured: boolean`（默认 `false`）
  - `series?: string`
  - `ogImage?: string`
- **`notes` 集合**（`glob({ pattern: '**/*.{md,mdx}', base: './src/content/notes' })`）：
  - `title: string`
  - `pubDate: Date`（`z.coerce.date()`）
  - `tags: string[]`（默认 `[]`）
  - `draft: boolean`（默认 `false`）
- **`projects` 集合**（`file('src/content/projects.json')`）：
  - `id: string`
  - `name: string`
  - `description: string`
  - `url: string`
  - `repo?: string`
  - `tech: string[]`
  - `status: 'active' | 'wip' | 'archived'`
  - `featured: boolean`
  - `order: number`

## 3. Astro 6 与生态关键陷阱及规避方案

1. **Content Config 位置与 API**：
   - 配置文件必须位于 `src/content.config.ts`（而非旧版 `src/content/config.ts`）。
   - Schema 校验从 `astro/zod` 导入 `z`（而非 `astro:content` 或独立 `zod`）。
   - Loader 必须显式使用 `astro/loaders` 中的 `glob()` 与 `file()`。
   - 条目标识符使用 `entry.id`（而非旧版 `entry.slug`），渲染内容必须使用 `import { render } from 'astro:content'; const { Content, headings } = await render(entry);`。
2. **Tailwind CSS v4 集成**：
   - 使用 `astro.config.mjs` 中的 `vite: { plugins: [tailwindcss()] }`（`@tailwindcss/vite`），禁止使用已废弃的 `@astrojs/tailwind`。
   - `global.css` 中通过 `@custom-variant dark (&:where(.dark, .dark *));` 将 `dark:` 变体绑定到根元素的 `.dark` 类，配合 `@plugin "@tailwindcss/typography";` 启用 `prose`。
3. **Expressive Code 与 MDX 顺序**：
   - `astro.config.mjs` 中 `expressiveCode(expressiveCodeConfig)` 必须在 `mdx()` 之前注册，确保 MDX 内代码块也被 Expressive Code 正确处理。
   - `themeCssSelector` 映射 `.dark` 与 `:root:not(.dark)`，与站点主题切换完全同步。
4. **Mermaid 无头浏览器避坑**：
   - 严禁使用 `rehype-mermaid`（依赖 Playwright 下载 Chromium）。
   - 改由自定义 `remark-mermaid` 插件将 ` ```mermaid ` 代码块转换为携带原始定义数据的安全占位容器，再由 `MermaidHydrator.astro` 在客户端检测存在容器后动态加载 `mermaid` 渲染并响应深浅主题变化。
5. **静态 OG 与 Pagefind 搜索**：
   - `resolveOgImageUrl(site, ogImage)` 统一将相对路径解析为完整绝对 URL，默认回退 `/og-default.png`。
   - `build` 脚本串联 `astro build && pnpm exec pagefind --site dist`，保证每次构建生成完整静态搜索索引。
