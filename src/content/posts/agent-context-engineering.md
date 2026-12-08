---
title: "Agent 上下文工程实践指南：从注意力预算、动态检索到工具契约设计"
description: "围绕注意力预算与 Context Rot，以 Write / Select / Compress / Isolate 四类手段为主线，系统拆解 System Prompt 编写、Just-in-Time 动态检索、四层上下文压缩、KV-Cache 前缀稳定性与生产级 Tool Schema 契约设计。"
pubDate: 2026-12-08
tags: ["Agent", "上下文工程", "AI 工程", "Prompt", "Tool Use"]
draft: false
featured: true
---

构建生产级 Agent 时，工程瓶颈往往不在模型本身的推理上限，而在**每一轮推理喂给模型的上下文质量**。上下文工程（Context Engineering）的核心目标，是在有限的上下文窗口内，为模型持续维持**最小的高信噪比信息集合**——覆盖静态指令、动态检索证据、多轮压缩记忆与工具交互契约的全生命周期治理。

## 一、为什么上下文工程决定 Agent 上限：Context Rot 与注意力预算

许多团队在遇到长对话遗忘或工具误调时，第一反应是“换一个支持 1M 窗口的模型”。但更大窗口并不等于更好的推理稳定性：

- **上下文腐烂（Context Rot）**：在大海捞针（Needle-in-a-Haystack）等评测中，随着上下文 Token 数量上升，所有模型准确召回信息与执行长程推理的能力都会下降。这种退化呈现为**性能渐变**，而非到了上限才突然断崖。
- **注意力预算（Attention Budget）**：如同人类的工作记忆，大语言模型（LLM）的注意力是一种**边际收益递减的有限资源**。每往上下文窗口塞入一个新 Token，都在消耗这份预算并摊薄关键信息的权重。

这种退化源于模型底层的三个架构与训练约束：

1. **Transformer 的 $O(n^2)$ 注意力稀释**：对于长度为 $n$ 的序列，自注意力机制需要在 $n$ 个 Token 之间建立 $n^2$ 对两两关联；序列越长，注意力分布越容易被无关内容稀释。
2. **训练分布偏差**：预训练语料中短序列远多于超长序列，模型在处理超长跨度依赖时，可调用的经验模式与有效参数支撑相对更少。
3. **位置编码插值（Position Encoding Interpolation）**：通过插值扩展上下文长度虽然让模型能够读取更长文本，但往往伴随着位置感知精度的轻微退化。

因此，**不能指望靠“更大的窗口”解决上下文管理问题**，必须把上下文当作稀缺资源精打细算。工程上，上下文治理可以收束为四个核心动作——**Write（外置写入）、Select（按需拉取）、Compress（摘要压缩）、Isolate（隔离执行）**：

```mermaid
flowchart LR
    Budget["有限注意力预算 / 防 Context Rot"] --> Write["Write：大结果与记忆外置"]
    Budget --> Select["Select：JIT 即时检索与按需加载"]
    Budget --> Compress["Compress：旧观测遮罩与结构化摘要"]
    Budget --> Isolate["Isolate：Sub-agent 与沙盒上下文隔离"]
```

| 动作 | 核心目标 | 典型工程手段 |
|-|-|-|
| **Write** | 防止单次长输出撑爆主窗口 | 大结果落盘外部存储，仅向窗口注入路径与头部预览 |
| **Select** | 用最小信噪比代价获取当前所需事实 | Just-in-Time 按需检索、轻量引用、静态索引与混合策略 |
| **Compress** | 控制多轮循环下的上下文增长斜率 | 旧观测遮罩（Observation Masking）、结构化增量压缩 |
| **Isolate** | 避免高噪音探索过程污染主推理线程 | 拆分子任务给独立上下文的 Sub-agent，仅回传提炼结论 |

## 二、System Prompt 工程：高度、结构与 KV-Cache 友好排布

System Prompt 是 Agent 上下文中最先进入模型视野的静态基石，编写重点在于把握抽象尺度、做好模块化隔离，并保护前缀缓存。

### 找准恰当的抽象高度（Right Altitude / Goldilocks Zone）

编写指令时要避开两个极端：

- **太低（过度硬编码）**：把所有边界条件和分支写成冗长的 `if-else` 逻辑——规则之间极易互相冲突，一旦遇到未预设的场景就会脆弱崩溃，维护成本极高。
- **太高（过于空泛）**：只写“你是一个聪明的专家，请准确完成任务”，或者错误假定模型天然了解团队隐含背景——模型缺乏明确的决策信号，输出飘忽不定。

**正确做法**：保持足够具体以稳定引导行为，同时保持足够灵活以提供强启发式（heuristics）。在指令中明确给出**核心目标、工作原则、决策优先级、停止条件**以及少量高质量示例，让模型在清晰边界内发挥泛化能力。

### 先最小化，再迭代

落地时遵循**先最小化，再迭代（Minimal first, then iterate）**：

- 先用当前能力最强的模型跑通一个最小化 Prompt。注意 `minimal` 不等于 `short`，而是**完整描述目标与约束所需的最小信息集合**。
- 上线前与测试中，根据真实失败模式（Failure Modes）有针对性地补充指令或示例，而不是凭直觉预先堆砌大量防御性废话。

### 模块化结构拆解

生产级 System Prompt 应使用 XML 标签（如 `<background_information>`、`<instructions>`）或清晰的 Markdown 标题分区，降低多任务指令之间的注意力串扰。典型结构包含五个模块：

- **Identity & Scope**：角色定位、核心目标以及明确“不做什么”。
- **Workflow & Verification**：推荐的工作流（如先查再改、先规划再执行）与**强制自检闭环**（例如“修改后必须运行验证工具并读取真实输出，禁止在未验证时宣称完成”）。
- **Tool Policy**：具体参数细节下沉到 Tool Schema；System Prompt 只规定**工具间的选择优先级、组合方式与防死循环规则**。
- **Guardrails & Escalation**：遇到模糊需求、权限受限或连续失败时，明确要求**停下来向用户确认或上报**，禁止强行猜测。
- **Output & Style**：面向终端用户或下游解析器的输出格式与表达规范。

### Few-shot 示例：精选典型，拒绝边界清单

不要把一大堆零散的 Edge Case 规则硬塞进 Prompt，而要精心挑选**多样化、具代表性的典型示例（diverse, canonical examples）**。对 LLM 而言，一组覆盖主要分歧路径的“一例胜千言”远比几十条零碎禁令更有效。

### 渐进式披露（Progressive Disclosure）

不要试图把整套业务文档、所有子任务细则一次性塞进 System Prompt。更好的做法是在常驻上下文中只保留**目录或能力索引**，让 Agent 通过工具（读取文件、查询知识库、按需加载 Skill）在真正需要某项规范时再拉取细节。

### KV-Cache 友好的工程排布

Agent 运行在多轮工具循环中，输入 Token 往往占总消耗的绝大部分。**保持 System Prompt 前缀高度静态**，才能让底层推理服务的 KV-Cache / Prompt Caching 发挥作用，显著压低延迟与费用。

> [!WARNING]
> **常见踩坑**：严禁在 System Prompt 最开头放置精确到秒的时间戳、动态计数器或实时环境变量。前缀哪怕每轮变化一个字符，都会导致整段前缀缓存哈希失效，缓存命中率直接归零。当前时间、环境状态与近期记忆等动态信息，一律追加到靠后的消息中注入。

### 确定性逻辑交给代码，迭代交给 Eval

权限校验、JSON Schema 强制约束、敏感操作拦截等确定性边界，应尽量放在代码层与 Harness 中兜底，不要全指望 System Prompt 的“口头劝说”。此外，每次修改指令都容易出现“按倒葫芦起了瓢”的回归问题，建议尽早沉淀 **20–30 条典型场景评测集（Evals）**，依靠 Trace 回放与客观指标迭代，而不是靠体感打补丁。

## 三、动态上下文检索（Select）：从预加载走向 Just-in-Time

把 Agent 还原到最精炼的定义——**LLMs autonomously using tools in a loop**（LLM 在循环中自主调用工具），就能看清上下文获取正在发生的范式转移。

### Just-in-Time（JIT）即时检索

传统流程习惯在推理开始前通过向量检索把大量资料预先塞满窗口；而 **Just-in-Time（JIT）策略**只在上下文中维护轻量级引用与标识符（如文件路径、SQL 查询语句、URL 链接），让 Agent 在运行时根据当前推理需要自主调用工具读取。

例如 **Claude Code** 在分析大型数据库或日志文件时，会自行编写定向查询并将输出落盘，再通过 `head`、`tail` 或局部行号读取命令查看关键片段，而从不把整份庞大对象直接载入上下文窗口。

### 元数据线索与渐进式披露

文件系统与外部环境中天然带有高价值隐性信号，Agent 可以利用这些元数据逐层探索、按需拼装认知，只把当前推理必需的内容留在工作记忆中：

- **目录与路径语义**：例如 `tests/test_utils.py` 与 `src/core_logic/test_utils.py` 仅从路径就能区分测试辅助与核心逻辑。
- **命名规范、文件大小与时间戳**：帮助 Agent 在真正打开文件前就过滤掉无关或过期文件，避免无效读盘消耗注意力预算。

### 权衡与混合策略（Hybrid Strategy）

纯运行时探索虽然保持了窗口干净、避开了向量索引过时的痛点，但也存在响应较慢、以及工具引导不足时 Agent 容易走入死胡同并浪费上下文的缺点。

因此工程实践中常用**混合策略**：
- 将最高频、变化缓慢的全局规范前置加载以保证首轮响应速度（如 Claude Code 启动时直接注入 `CLAUDE.md`），同时保留 `glob`、`grep` 等工具供运行时按需探索。
- 在法务合同、金融研报等核心语料变动较慢的场景中，静态索引检索与运行时工具下钻结合的混合模式尤为有效。

归根结底，随着底层模型探索能力不断增强，应主动减少过度人工编排，坚持 **Do the simplest thing that works**。

## 四、上下文压缩与隔离（Write / Compress / Isolate）：四层渐进治理

当任务进入多轮执行阶段，上下文体积必然持续膨胀。治理压缩应遵循**从无损到有损、从低复杂度到高复杂度**的顺序逐层叠加，而不是一上来就编写复杂的摘要 Prompt：

```mermaid
flowchart LR
    L1["L1 无损：大结果外置 (Offloading)"] --> L2["L2 低损：旧观测遮罩 (Observation Masking)"]
    L2 --> L3["L3 有损：结构化增量压缩 (Anchored Compaction)"]
    L3 --> L4["L4 架构级：子任务隔离 (Sub-agent Isolation)"]
```

- **L1 · 大结果外置（Offloading / Write）**：当工具返回的日志、查询结果或文件内容超过阈值（如数千 Tokens）时，将其完整写入外部文件或对象存储，上下文中仅塞入「文件路径 + 头部预览 / 元信息」，需要细节时再由模型按行切片读取。
- **L2 · 旧观测遮罩（Observation Masking / Tool-Result Clearing）**：保留最近 $K$ 轮的完整交互细节；对于更早的轮次，保留模型的 `Thought + Tool Call` 决策链路，将冗长的 `Tool Output` 替换为简短占位符。这是工程中性价比最高的无模型压缩手段。
- **L3 · 结构化增量压缩（Anchored Compaction）**：当上下文逼近窗口水位或某个自然子任务结束时触发。**不要让模型自由发挥写散文式摘要**，而应强制按固定 Schema 提炼状态：
  - 当前目标（Current Goal）
  - 硬性约束（Constraints）
  - 已修改文件与现状（Modified Files & Status）
  - 试错记录与未解决报错（Attempted Fixes & Open Errors）
  - 下一步计划（Next Steps）
- **L4 · 子任务隔离（Sub-agent Isolation）**：将代码库探索、多文档检索、批量文件审阅等高噪音子任务拆给拥有独立上下文窗口的 Sub-agent 执行，主线程只接收其提炼后的结构化结论。

| 层级 | 信息损失 | 实现复杂度 | 适用时机 | 核心收益 |
|-|-|-|-|-|
| **L1 大结果外置** | 无损（可按需回读） | 低 | 单次工具返回超长文本时 | 阻断单步撑爆窗口，保留回溯能力 |
| **L2 旧观测遮罩** | 低损（保留调用意图） | 低 | 多轮连续工具执行中 | 性价比最高，零额外 LLM 调用成本 |
| **L3 结构化压缩** | 可控有损 | 中 | 逼近高水位或子任务收尾时 | 冻结关键状态，防止长程目标漂移 |
| **L4 子任务隔离** | 架构级过滤噪音 | 中高 | 需要大量盲搜、多文件阅读时 | 彻底保护主线程注意力预算 |

> [!WARNING]
> **Prompt Caching 避坑**：如果使用的模型启用了 Prompt Caching，**切忌每轮都滑动截断或微调历史前缀**。频繁改动前缀会导致缓存命中率归零，反而让账单与延迟双双恶化。更划算的做法是配合 L1/L2 控制增速，攒到较高水位后再一次性触发 L3 Compaction。

## 五、工具设计即上下文工程：六项原则与生产级 Schema 实战

工具（Tools）是 Agent 与外部世界交互的契约，更是上下文中最容易被忽视的 Token 消耗大户与错误源头。检验工具集设计是否合格，有一条**黄金标准**：**如果连人类工程师都无法明确说出某个场景下该用哪个工具，就别指望 AI Agent 能做好。**

### 工具设计的六项核心原则

1. **按「任务意图」封装，不要 1:1 裸包底层 API**
   - 避免把几十个细碎的 CRUD 接口直接暴露给模型（如拆成 `list_users`、`list_events`、`create_event`），否则模型必须在上下文中自己完成多步 ID 拼接与翻页，极易出错且浪费轮次。
   - 优先封装成**高杠杆的业务动作**（例如 `schedule_event` 或 `get_customer_context`），把应用代码能够确定推断的上下文参数（如 `org_id`、当前 `user_id`）留在执行层自动注入，不要让模型去猜。
2. **工具名称、Schema 和 Description 就是 Prompt**
   - 模型看不到你的实现代码，只能完全依赖工具名、参数 Schema 与说明文档做决策。
   - **清晰命名空间**：跨系统接入时统一前缀（如 `github_create_issue` vs `jira_create_issue`），避免相近动词混淆。
   - **明确使用边界**：Description 要写清*什么时候该用、什么时候不该用*，配合格式示例（如 `YYYY-MM-DD`）；参数尽量扁平化，多用强类型与 `enum`，少用无约束的深层嵌套 JSON。
   - **防错设计**：从接口约束层直接堵住模型常犯错误（例如强制要求绝对路径而非相对路径）。
3. **返回值追求高信噪比与 Token 效率**
   - 工具返回占用的每一个 Token 都在挤占后续推理的注意力预算。
   - 剥离无意义的底层噪音（如冗长 UUID、base64 载荷、无关审计字段），优先返回人类与模型直接可读的业务字段；面对长列表或大文件，**默认分页、截断或返回路径加头部摘要**。
4. **错误信息要「可自愈」（Actionable Errors）**
   - 不要因为参数校验失败直接抛出异常中断 Agent 循环，也不要返回 `500 Internal Error` 这类毫无指导意义的报错。
   - 把错误作为正常工具结果返回，并明确告知模型**错在哪里、下一步怎么改**，例如：`日期格式错误，收到 "10/12/2026"，请改为 "YYYY-MM-DD" 格式如 "2026-10-12" 后重试`。
5. **控制工具规模，兼顾上下文与 KV-Cache**
   - 工具过多且功能重叠时，模型选错工具的概率会显著上升。工具集膨胀时主要有三种工程解法：
     - **按需发现 / 代码编排**：提供 `search_tools` 工具做延迟发现，或允许模型通过编写代码按需编排调用（如 MCP Code Execution 模式）。
     - **Mask 而非 Remove**：不要在对话中途频繁增删 Prompt 里的工具定义（这会击穿 KV-Cache 导致延迟与成本飙升），而是保持工具定义列表前缀稳定，在解码层或状态机中屏蔽当前阶段不可用的工具。
     - **Sub-Agent 隔离**：跨多个大业务领域时，拆给仅挂载各自工具子集的专用子 Agent。
6. **安全护栏与幂等性**
   - **最小权限 + 读写分离**：只读查询默认放行，涉及删除、发邮件、资金或线上变更的高危写操作，应接入权限校验或 **Human-in-the-Loop（人工审批）**。
   - **幂等保护**：模型在网络超时或工具报错时经常发起重试，写操作必须在执行层做好去重或幂等键保护。
   - **输出脱敏**：在工具结果进入模型上下文前，过滤密钥、Token 等敏感凭证，并防范外部内容夹带的间接 Prompt 注入。

### 生产级 Tool Schema 实战对照

以电商客服系统中的订单工具为例，对比常见踩坑写法与生产级推荐设计。

#### 反面示例（常见踩坑写法）

```json
{
  "name": "query_orders",
  "description": "查询订单接口",
  "inputSchema": {
    "type": "object",
    "properties": {
      "tenant_id": { "type": "string" },
      "user": { "type": "string", "description": "用户" },
      "filter": {
        "type": "object",
        "description": "过滤条件JSON"
      },
      "date_range": { "type": "string", "description": "日期范围" },
      "page_size": { "type": "integer" }
    },
    "required": ["tenant_id", "filter"]
  }
}
```

这个定义存在五个典型隐患：

- `tenant_id` 属于系统鉴权上下文，不应该暴露给模型填写（模型要么瞎编，要么产生越权查询风险）。
- `user` 语义模糊：模型无法判断该填用户名、手机号、邮箱还是数据库 ID。
- `filter` 是无约束的黑盒嵌套对象，模型大概率会幻觉出后端根本不存在的字段名。
- `date_range` 缺乏格式约束，模型可能传入 `"最近7天"`、`"2026/12/01-2026/12/08"` 或时间戳。
- 没有限制返回规模与详细度，一次查询可能吐出数百条全量订单 JSON，瞬间撑爆上下文窗口。

#### 正面示例 1：查询类工具 `orders_search`

```json
{
  "name": "orders_search",
  "description": "按条件检索订单列表，返回订单摘要与分页游标。用于核实客户下单记录、查找未知订单号或筛选特定状态的订单。\n\n使用说明：\n- 如果已经知道确切的订单号（如 ORD-20261201-8842），请优先调用 `orders_get_detail` 而非本工具。\n- 为避免结果过多，请至少提供一个过滤条件（如 customer_email、status 或日期范围）。\n- 默认返回精简摘要（summary）；仅在需要商品明细和收货地址时再将 detail_level 设为 full。",
  "inputSchema": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "customer_email": {
        "type": "string",
        "description": "客户注册邮箱，精确匹配（例如：alice@example.com）。不要传姓名或用户 ID。"
      },
      "status": {
        "type": "string",
        "enum": [
          "pending_payment",
          "paid",
          "shipped",
          "delivered",
          "refunded",
          "cancelled"
        ],
        "description": "按订单状态过滤。不传则返回全部状态。"
      },
      "created_after": {
        "type": "string",
        "description": "起始下单日期（含当天），严格使用 ISO 8601 格式 YYYY-MM-DD（例如：2026-11-01）。"
      },
      "created_before": {
        "type": "string",
        "description": "截止下单日期（含当天），严格使用 ISO 8601 格式 YYYY-MM-DD（例如：2026-12-08）。"
      },
      "detail_level": {
        "type": "string",
        "enum": ["summary", "full"],
        "default": "summary",
        "description": "返回详细程度：summary 仅含订单号、金额、状态和下单时间（省 Token，默认）；full 额外包含商品项和物流单号。"
      },
      "limit": {
        "type": "integer",
        "minimum": 1,
        "maximum": 20,
        "default": 5,
        "description": "单次返回最大条数，默认 5，最大 20。"
      },
      "cursor": {
        "type": "string",
        "description": "分页游标，仅在需要翻阅下一页时填入上次返回的 next_cursor。"
      }
    },
    "required": []
  }
}
```

#### 正面示例 2：写操作 / 高危工具 `orders_create_refund`

写操作除了参数清晰外，还需要在描述与 Schema 中明确**前置条件**、**防错约束**与**安全边界**：

```json
{
  "name": "orders_create_refund",
  "description": "为已支付订单发起退款申请（不可逆资金操作）。\n\n调用前提：\n- 必须先调用 `orders_get_detail` 确认订单状态为 paid/shipped/delivered 且可退金额充足。\n- 严禁在未经用户明确确认金额与原因的情况下调用本工具。",
  "inputSchema": {
    "type": "object",
    "additionalProperties": false,
    "properties": {
      "order_id": {
        "type": "string",
        "pattern": "^ORD-[0-9]{8}-[0-9]{4,}$",
        "description": "待退款的订单号（例如：ORD-20261201-8842）。"
      },
      "amount_cents": {
        "type": "integer",
        "minimum": 1,
        "description": "退款金额，单位为「分」（整数，例如 19900 表示 199.00 元）。必须小于等于订单可退余额。"
      },
      "reason_code": {
        "type": "string",
        "enum": [
          "damaged_item",
          "wrong_item",
          "late_delivery",
          "customer_remorse",
          "duplicate_charge"
        ],
        "description": "标准化退款原因编码。"
      },
      "reason_note": {
        "type": "string",
        "maxLength": 200,
        "description": "面向财务审核的简短补充说明（不超过 200 字）。"
      }
    },
    "required": ["order_id", "amount_cents", "reason_code"]
  }
}
```

> 隐式上下文（如 `operator_id`、`tenant_id`）以及根据 `order_id + amount_cents` 生成的幂等键 `idempotency_key`，均由服务端执行层根据当前会话自动注入，不暴露在 Schema 中。

#### 关键设计拆解

1. **命名带命名空间**：`orders_search`、`orders_get_detail`、`orders_create_refund` 使用统一前缀，当系统同时接入订单、库存、工单等数十个工具时，模型能够直接按前缀归类。
2. **Description 写清「分工」和「边界」**：不仅说明自身用途，还主动提示*何时改用其他工具*（已知订单号时直接调 `orders_get_detail`），大幅降低误调用率。
3. **参数扁平化 + 强约束**：
   - 将模糊的 `date_range` 拆分为 `created_after` 与 `created_before`，并用具体例子钉死 `YYYY-MM-DD`。
   - 用 `enum`、`minimum`/`maximum`、`pattern`、`additionalProperties: false` 把模型传参犯错的空间压缩到最小。
   - 金额字段使用整数 `amount_cents` 明确单位为「分」，避免模型传入 `"¥199"` 或引发浮点精度误差。
4. **把 Token 效率做进参数里**：提供 `detail_level`（默认 `summary`）与较小的默认 `limit: 5`，配合 `cursor` 游标分页，从源头防止单次查询撑爆上下文。
5. **鉴权与隐式上下文留在代码层**：模型只负责填写「业务意图参数」，租户隔离、操作人身份与幂等控制全部留在代码执行层。

#### 配套返回值与可自愈报错设计

好的工具契约不仅要约束输入，**正常返回与错误提示**同样决定了下一轮上下文的信噪比：

正常返回保持字段精简，并给出分页线索：

```json
{
  "orders": [
    {
      "order_id": "ORD-20261201-8842",
      "status": "delivered",
      "total": "199.00 CNY",
      "created_at": "2026-12-01"
    }
  ],
  "total_matched": 12,
  "has_more": true,
  "next_cursor": "cur_9f8a7b"
}
```

当参数校验失败时，不抛异常中断循环，而是返回可自愈的错误结构，直接指明修正方式：

```json
{
  "error": "INVALID_PARAMETER",
  "message": "created_after 格式无效，收到 '2026/11/01'。请使用 ISO 8601 格式 YYYY-MM-DD（例如 '2026-11-01'）重新调用。"
}
```

---

上下文工程的本质并不是堆砌复杂的提示词技巧或编排框架，而是把模型的注意力视作最稀缺的运行预算——通过稳定的静态前缀、按需拉取的轻量检索、分层的无损/可控压缩，以及契约清晰的工具边界，在每一轮推理中只提供恰到好处的信息。
