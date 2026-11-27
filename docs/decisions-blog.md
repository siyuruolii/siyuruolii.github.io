# 个人技术博客（Prototype B）决策记录

本文档记录项目启动阶段（Gate 1 与 Gate 2）确认的产品边界、技术选型与明确的非目标。

## 1. 产品定位与原型（Gate 1）

- **原型选择**：Prototype B —— 个人主页 + 博客文章（Posts）+ 轻量化短记（Notes/TIL）+ 项目展示（Projects）+ 关于（About）。
- **视觉与排版基调**：
  - 极简编辑 / 极客美学：高留白、黑/白/Zinc 中性基底 + 克制的 Indigo 单一强调色。
  - 深色模式使用深炭灰背景（`#141417`）而非纯黑，浅色模式使用 `#fafafa` 背景与 `#18181b` 文字；提供浅色 / 深色 / 跟随系统三态切换与 `<head>` 内联防闪烁（anti-FOUC）脚本。
  - 中文优先排版：正文容器最大宽度 `68ch`，行高 `1.75`，兼顾中文字符与英文/代码混排阅读体验。
- **目标读者与语言**：简体中文为主（`<html lang="zh-CN">`），内容以本地 Git 仓库中的 Markdown / MDX 与 JSON 为唯一数据源。

## 2. 技术栈确认（Gate 2）

- **核心框架**：Astro（v6+ Content Layer API）+ TypeScript（strict）+ Tailwind CSS v4（`@tailwindcss/vite`）
- **包管理与脚本**：`pnpm`
- **内容与富文本能力**：
  - `@astrojs/mdx`：支持 MDX 文章与短记
  - `astro-expressive-code`：代码块高亮、行号、复制按钮与双主题联动（`github-light` / `github-dark-dimmed`）
  - `remark-math` + `rehype-katex` + `katex`：LaTeX 数学公式渲染
  - `mermaid` + 自定义 `remark-mermaid` 与客户端 `MermaidHydrator.astro`：静态保留图表源码并在浏览器端渲染（不引入 Playwright / headless Chromium）
- **站点功能**：
  - 搜索：`pagefind`（构建后静态索引 `dist/`）+ 自定义 `SearchModal.astro`（`Ctrl/Cmd+K` 与触发按钮）
  - 订阅与发现：`@astrojs/rss`、`@astrojs/sitemap`
  - OG 图片：`@resvg/resvg-js` 构建时生成默认或文章级静态 OG PNG
  - 评论：`GiscusComments.astro`（默认 `enabled: false`，由 `src/site.config.ts` 控制）
- **测试与校验**：`astro check`（类型校验）+ `vitest`（纯逻辑单元测试）
- **部署目标**：Cloudflare Pages 静态托管（纯静态输出，无需 SSR adapter）

## 3. 明确的非目标（Explicit Non-Goals）

为保持架构极简、零运维成本与快速交付，以下内容**明确不做**：

1. **无 Web CMS、无数据库、无用户登录/鉴权**：所有内容通过 Git 仓库的 Markdown/MDX/JSON 管理。
2. **不做多语言国际化（i18n）**：专注简体中文主站，不引入路由前缀切换或翻译同步体系。
3. **不强制文章封面图（Cover Image）**：列表与详情页保持纯文字极简排版，避免无图文章版式失衡或强迫配图。
4. **不引入重型动画库或第三方追踪/埋点 SDK**：不集成 Framer Motion / GSAP 等重型动画库，不默认嵌入分析追踪脚本。
5. **不在构建期依赖 Playwright / Chromium**：Mermaid 等图表不得使用 `rehype-mermaid` + Playwright，避免 CI/本地构建环境膨胀与失败。
