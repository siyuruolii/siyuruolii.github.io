---
title: "缓存系统工程笔记：从局部性失效到多级一致性权衡"
description: "梳理服务端与边缘静态资源场景下常见的缓存策略、击穿防护与失效模型，以及在读多写少系统中的实际权衡。"
pubDate: 2025-11-20
tags: ["工程实践", "缓存设计", "性能优化"]
draft: false
featured: false
---

在读多写少的工程系统里，缓存几乎总是性价比最高的性能优化手段；但一旦边界条件考虑不周，缓存也是最容易制造「幽灵脏数据」与雪崩故障的源头。这篇笔记整理了近期在服务侧与静态边缘托管中复盘过的几个核心问题。

## 缓存策略的常见误区

很多线上事故并非源于缓存命中率不够高，而是源于**把缓存当成强一致存储**，或者忽略了回源瞬间的并发放大效应。

> [!NOTE] 局部性优先原则
> 在引入分布式 Redis 集群之前，先确认单机进程内缓存（如带 TTL 的 LRU Map）或 HTTP `Cache-Control` 边缘缓存是否已经能够吸收 80% 以上的重复请求。

### 常用缓存模式对比

| 模式名称 | 写入路径 | 读取体验 | 适用场景 | 潜在风险 |
| --- | --- | --- | --- | --- |
| Cache-Aside | 先写库，再删缓存 | 未命中时回源回填 | 通用业务查询 | 并发读写下的短暂窗口不一致 |
| Read-Through | 由缓存代理层统一回源 | 调用方无感知 | 标准化 KV 存储 | 缓存层耦合数据源协议 |
| Stale-While-Revalidate | 过期后先返回旧值再异步刷新 | 尾延迟极稳 | 静态页面、配置分发 | 读到短时间窗口内的陈旧版本 |

## Singleflight 防止缓存击穿

当某个热点 Key 在同一毫秒过期，数百个并发请求同时穿透到下游数据库，就会形成典型的**缓存击穿（Cache Breakdown）**。用 Go 或 TypeScript 都可以写出非常轻量的 `Singleflight` 合并器，让同一时刻针对相同 Key 的并发回源只执行一次：

```ts title="src/lib/singleflight.ts"
export class Singleflight<T> {
  private inflight = new Map<string, Promise<T>>();

  async do(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key);
    if (existing) {
      return existing;
    }

    const promise = fn().finally(() => {
      this.inflight.delete(key);
    });

    this.inflight.set(key, promise);
    return promise;
  }
}
```

> [!TIP] 别忘了配合抖动（Jitter）
> 如果大量缓存在同一批预热任务中写入并设置了完全相同的 TTL，即便有 `Singleflight` 保护单个 Key，依然会在到期时刻引发集体回源。为 TTL 叠加随机抖动（例如 $\pm 10\%$）能有效打散回源峰值。

## 静态站点与边缘缓存的协同

在纯静态博客与前端构建产物中，缓存设计反而可以做到极度简单可靠：

1. **带内容哈希的构建产物**：如 `/_astro/*` 下的 JS/CSS 资源，可以直接配置长效不可变缓存 `Cache-Control: public, max-age=31536000, immutable`。
2. **HTML 文档与索引清单**：如文章 HTML 与 `rss.xml`，应采用短缓存配合 `must-revalidate` 或由部署平台在每次发布后自动刷新边缘节点。

当内容更新与资源哈希彻底解耦后，既能获得近乎 100% 的边缘命中率，又无需担心发布新文章后读者看到旧样式。
