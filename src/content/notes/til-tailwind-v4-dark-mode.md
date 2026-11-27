---
title: "TIL：Tailwind CSS v4 中让 dark: 变体跟随 html.dark 切换"
pubDate: 2026-03-10
tags: ["Tailwind", "CSS"]
draft: false
---

在 Tailwind CSS v4 中不再需要传统 `tailwind.config.js` 里的 `darkMode: 'class'`。如果想让 `dark:*` 工具类响应根元素上的 `.dark` 类名（而不是仅跟随系统 `prefers-color-scheme`），只需在主样式入口添加一行 `@custom-variant`：

```css title="src/styles/global.css"
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));
```

配合 `<head>` 中的内联防闪烁脚本，即可在 `light` / `dark` / `system` 三态切换时保持 CSS 变量与 Tailwind 工具类完全一致。
