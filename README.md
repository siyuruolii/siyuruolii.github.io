# 墨迹数字花园

基于 Astro、Tailwind CSS v4、TypeScript 与 Pagefind 构建的极简中文个人博客与数字花园，面向 Cloudflare Pages 纯静态部署。

## 常用命令

```bash
pnpm dev       # 启动本地开发服务器
pnpm check     # 运行 Astro 与 TypeScript 类型检查
pnpm test      # 运行 Vitest 单元测试
pnpm build     # 构建静态站点并生成 Pagefind 搜索索引（输出到 dist/）
pnpm preview   # 本地预览 dist/ 构建产物（含完整搜索索引）
```

> 提示：`pnpm dev` 模式下不生成静态搜索索引，执行 `pnpm build && pnpm preview` 可本地验证完整 Pagefind 搜索体验。

## 目录结构

```text
src/
├── site.config.ts           # 全站配置（站点信息、导航、社交链接、Giscus）
├── content.config.ts        # Astro Content Layer Schema 定义
├── content/
│   ├── posts/               # 长文章（.md / .mdx）
│   ├── notes/               # 短记 / TIL（.md / .mdx）
│   └── projects.json        # 项目展示清单
├── lib/                     # 内容工具函数、OG 解析、Giscus 校验与 Markdown 插件
├── layouts/                 # 页面基础布局
├── components/              # 页眉、页脚、主题切换、搜索弹窗、Mermaid 与 Giscus
├── pages/                   # 页面路由、RSS (/rss.xml) 与独立搜索页 (/search)
└── styles/                  # Tailwind v4 主题变量与排版样式
public/
├── og-default.png           # 默认 Open Graph 封面图（1200x630）
└── _headers                 # Cloudflare Pages 安全响应头与缓存策略
scripts/
└── generate-og-default.mjs  # 使用 @resvg/resvg-js 生成默认 OG 图片
```

## 站点配置

编辑 `src/site.config.ts` 中的 `siteConfig`：

- 修改 `title`、`description`、`author`、`bio`、`now` 与正式域名 `siteUrl`。
- 调整顶部导航 `nav` 与页脚/首页社交链接 `social`。

## 编写内容

### 1. 发布文章（`src/content/posts/`）

新建 `.md` 或 `.mdx` 文件，Frontmatter 示例：

```yaml
---
title: "文章标题"
description: "一句话摘要，用于列表与 SEO Meta"
pubDate: 2026-04-01
tags: ["Astro", "架构"]
draft: false
featured: false
# updatedDate: 2026-04-05
# series: "系列名称"
# ogImage: "/images/custom-og.png"
---
```

支持 Expressive Code 代码高亮、KaTeX 数学公式（`$...$` / `$$...$$`）、Mermaid 图表（```` ```mermaid ````）与 Callout 提示块（`> [!NOTE]` 等）。

### 2. 记录短记（`src/content/notes/`）

新建 `.md` 或 `.mdx` 文件，Frontmatter 示例：

```yaml
---
title: "短记标题"
pubDate: 2026-04-01
tags: ["TIL"]
draft: false
---
```

### 3. 维护项目（`src/content/projects.json`）

按如下结构添加项目条目（`status` 可选 `active` | `wip` | `archived`）：

```json
[
  {
    "id": "example-project",
    "name": "项目名称",
    "description": "项目简介",
    "url": "https://example.com",
    "repo": "https://github.com/example/repo",
    "tech": ["TypeScript", "Astro"],
    "status": "active",
    "featured": true,
    "order": 1
  }
]
```

## 启用 Giscus 评论

1. 确保 GitHub 仓库已开启 Discussions 并安装 [Giscus App](https://giscus.app/)。
2. 在 `src/site.config.ts` 中配置 `giscus`：

```ts
giscus: {
  enabled: true,
  repo: 'owner/repo',
  repoId: 'R_kgDO...',
  category: 'Announcements',
  categoryId: 'DIC_kwDO...',
  mapping: 'pathname',
  lang: 'zh-CN',
}
```

当 `enabled` 为 `false` 或缺少必填 ID 时，站点不会加载任何外部评论脚本。评论主题会自动与站内浅色/深色模式同步。

## 部署到 Cloudflare Pages

1. 在 Cloudflare Pages 创建项目并关联仓库。
2. 配置构建参数：
   - **Build command**：`pnpm build`
   - **Build output directory**：`dist`
3. 添加环境变量：
   - `NODE_VERSION` = `24`
4. `public/_headers` 会随静态产物自动生效，为站点添加安全响应头，并为 `/_astro/*` 与 `/pagefind/*` 启用长期不可变缓存。
