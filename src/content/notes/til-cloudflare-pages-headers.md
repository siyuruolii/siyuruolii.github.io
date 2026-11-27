---
title: "TIL：Cloudflare Pages 中为带哈希静态资源与搜索索引配置缓存头"
pubDate: 2026-02-26
tags: ["Cloudflare", "缓存"]
draft: false
---

在纯静态站点部署到 Cloudflare Pages 时，可以在 `public/_headers` 中为不同路径设置差异化的 `Cache-Control` 策略：

```text title="public/_headers"
/_astro/*
  Cache-Control: public, max-age=31536000, immutable

/pagefind/*
  Cache-Control: public, max-age=3600, must-revalidate
```

这样构建生成的不可变资源可以长期缓存，而每次发版都会重建的 Pagefind 搜索索引分片则会在合理时间内自动刷新，避免新文章发布后检索不到。
