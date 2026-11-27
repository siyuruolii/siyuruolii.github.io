# Blog MVP 实施计划（SPEC READY）

状态：**SPEC READY**（已通过 Gate 1 / Gate 2 确认）

## 垂直切片划分（5 Vertical Slices）

### Slice 1：工程基座、核心布局与 Prototype B 首页（Phase A）
- 初始化 Git 仓库与依赖锁（一次性安装 Slices 1–4 全部依赖）。
- 配置 `astro.config.mjs`、`src/site.config.ts`、`src/content.config.ts` 与所有 Phase B 接缝桩。
- 实现 `src/lib/content.ts` 纯函数与集合访问器，并附带 `tests/content.test.ts` 单元测试。
- 实现 Tailwind v4 主题变量、防闪烁脚本、`BaseLayout`、`Header`、`Footer`、`ThemeToggle`、`ProjectCard`。
- 实现 `index.astro`、`projects.astro`、`about.astro`、`404.astro` 与示例 `projects.json`。
- 验收：`pnpm check && pnpm test && pnpm build` 全部通过。

### Slice 2：Markdown / MDX 增强管线（代码高亮、数学公式、Mermaid、排版精修）
- 完善 `src/lib/markdown/index.ts`（`remark-math`、`rehype-katex`、自定义 `remark-mermaid`）。
- 完善 `src/components/MermaidHydrator.astro`（客户端按需加载 Mermaid、支持主题切换重绘）。
- 完善 `src/styles/prose.css`（68ch 中文排版、代码块间距、表格、引用、KaTeX 与 Mermaid 样式）。

### Slice 3：文章（Posts）与短记（Notes）内容流及标签归档页
- 完善 `src/pages/posts/index.astro`、`src/pages/posts/[...id].astro`（目录 TOC、阅读时间、系列/标签、上下篇、评论插槽）。
- 完善 `src/pages/notes/index.astro`、`src/pages/notes/[...id].astro` 与标签归档页 `src/pages/tags/[tag].astro`。
- 提供首批高质量示例中文技术文章与短记（验证代码高亮、数学公式与 Mermaid 图表）。

### Slice 4：全站发现能力与静态产物（Pagefind 搜索、RSS、OG 图片、Giscus）
- 实现 `src/components/SearchModal.astro`（`Ctrl/Cmd+K` 唤醒、Pagefind 检索、键盘导航）与 `/search` 独立页。
- 实现 `src/pages/rss.xml.ts`（`@astrojs/rss`）。
- 通过 `scripts/generate-og-default.mjs`（基于 `@resvg/resvg-js`）预生成静态默认 OG 图 `public/og-default.png`，并由 `src/lib/og.ts` 统一解析默认图与文章自定义 `ogImage` URL。
- 实现 `src/components/GiscusComments.astro`（支持主题同步与 `siteConfig.giscus.enabled` 开关）。

### Slice 5：端到端验收与发布准备
- 全量内容与交互验证（亮暗模式、搜索索引、RSS XML、OG 图片、移动端响应式、404）。
- Cloudflare Pages 构建命令与输出目录（`pnpm build` / `dist`）最终核验。
