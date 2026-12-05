---
title: "Agent 上下文工程全景（2026 版）：从四大奠基实践到 Harness Engineering"
description: "以 Anthropic、Manus、LangChain 与 Cognition 四篇 2025 奠基实践为底座，结合 2025 年底至 2026 年的 Agent Skills、按需工具搜索、编程式工具调用、服务端压缩与 Harness Engineering 演进，系统梳理生产级 Agent 的上下文架构。"
pubDate: 2026-11-28
tags: ["AI Agent", "上下文工程", "Harness Engineering", "工程实践"]
draft: false
featured: false
---

当应用开发的重心从单轮分类与文本生成转向多轮循环、自主调用工具的 AI Agent 时，单纯打磨 System Prompt 的静态「提示词工程（Prompt Engineering）」已经不够用了。每跑一轮循环，工具输出、环境状态、对话历史和外部检索结果都在持续改写模型推理时看到的输入。决定 Agent 上限的，往往不再是某一句措辞，而是**上下文工程（Context Engineering）**——在每一步推理前，动态策展进入有限上下文窗口的 token 集合。

2025 年中期，业界四篇奠基性工程文章几乎同时把上下文工程推到了核心舞台：

- **Anthropic** 给出核心准则：在每一步推理中寻找「最小且高信噪比的 token 集合」，以最大化模型产出期望行为的概率；
- **LangChain** 借用 Andrej Karpathy「LLM 是 CPU、上下文窗口是 RAM」的操作系统类比，把所有工程手段抽象为 **Write、Select、Compress、Isolate** 四大原语；
- **Manus** 在经历四次架构重写（自嘲为“随机研究生下降”，Stochastic Graduate Descent）后，赌注前沿模型的上下文学习能力而非自训练端到端模型（“做随潮水升起的船，而不是钉在海底的柱子”），并把焦点压到生产环境的核心约束——**KV-Cache 命中率**与文件系统外存；
- **Cognition（Devin 团队）** 直言上下文工程是 Agent 工程师的头号工作，并从决策一致性出发，剖析了盲目拆分多 Agent 带来的隐性冲突。

从 2025 年底到 2026 年，这些一线模式完成了两次关键演化：**向下**沉淀为平台与模型原生能力（`defer_loading` 按需工具搜索、编程式工具调用、服务端 Compaction、Agent Skills 开放标准）；**向上**则扩展为更完整的 **Harness Engineering**（通过外围环境设计、前馈引导与反馈校验闭环，让 Agent 稳定跑完跨小时乃至跨天的复杂任务）。

| 来源团队（2025 奠基） | 核心视角 | 核心概念 / 心智模型 | 最独特的工程贡献 | 主要解决的痛点 |
| --- | --- | --- | --- | --- |
| **Anthropic** | 模型注意力与信息论 | 最小高信噪比 token 集、Context Rot、渐进式披露 | System Prompt 恰当高度、JIT 即时检索、工具结果清理与子代理摘要 | 上下文信噪比下降、长程任务失焦 |
| **LangChain** | 系统化分类与状态编排 | LLM = CPU，窗口 = RAM；Write / Select / Compress / Isolate | 区分沙盒/Runtime State 隔离、长期记忆分类与评测观测闭环 | 概念零散、缺乏状态编排与效果归因 |
| **Manus** | 生产性能、成本与注意力操控 | KV-Cache 命中率第一、Append-Only、可还原外存 | `Mask, Don't Remove`、重写 `todo.md` 复述、保留错误轨迹、打破模板惯性 | 100:1 输入输出比下的延迟/成本爆炸与长链条漂移 |
| **Cognition** | 轨迹一致性与决策协调 | 动作携带隐性决策（Implicit Decisions） | 两条第一性原理、对并行多 Agent 的反例剖析与单线程压缩 | 多代理上下文割裂、并行写入冲突与误解传递 |

## 为什么“百万窗口”救不了 Agent？

直觉上，只要把窗口撑到 128K、200K 甚至百万 token，似乎就能把所有资料全塞进去。但四篇奠基文章从模型架构、失效模式与生产成本三个层面同时否定了这种做法：

1. **注意力预算与 Context Rot（Anthropic）**：大模型与人类工作记忆类似，拥有边际收益递减的「注意力预算（Attention Budget）」。大海捞针评测表明，随着上下文变长，所有模型的精准召回与长程推理都会出现**渐进式退化（Context Rot）**而非突然断崖。其底层根源有三点：Transformer 架构下 $n$ 个 token 需要维护 $O(n^2)$ 规模的两两注意力关系，序列越长注意力越被稀释；预训练语料以短序列为主，模型缺少处理超长程依赖的专用参数分布；位置编码插值（Position Encoding Interpolation）虽然扩展了长度上限，也会轻微折损位置感知精度。
2. **长上下文的四种具体病症（LangChain 引用 Drew Breunig）**：即便远未触及窗口上限，未经管理的上下文也会按四种方式坏掉——
   - **Context Poisoning（上下文中毒）**：某一步的幻觉或错误结论一旦写入历史或摘要，后续所有推理都会把它当成既定事实不断放大；
   - **Context Distraction（上下文分心）**：冗长的历史压倒了模型在预训练中学到的行为直觉，导致局部信息干扰全局判断；
   - **Context Confusion（上下文混淆）**：多余的工具定义、陈旧数据或无关文档误导模型选错工具或偏离格式；
   - **Context Clash（上下文冲突）**：窗口内不同来源的规则、历史状态或指令彼此矛盾，模型无所适从。
3. **100:1 的输入输出经济学（Manus）**：与普通聊天机器人不同，Agent 每轮循环都会把动作和环境观察（网页、日志、文件片段）追加进上下文，而模型输出的通常只是简短的结构化函数调用。Manus 生产环境的平均**输入输出 token 比高达 100:1**。即使窗口能装下，每轮把几十万 token 重新传输并做 prefill 计算，首字延迟（TTFT）与 API 成本都会失控。

> [!IMPORTANT] 核心原则
> 窗口容量是技术上限，不是可用预算。上下文工程的目标不是「尽可能多塞信息」，而是在严格控制前缀稳定性与信噪比的前提下，只让当前一步真正需要的信号进入工作记忆。

## 静态基座与隐蔽陷阱：提示词、工具与示例

进入动态循环之前，系统提示词、工具空间和示例这三块静态基座往往已经埋下了 Agent 失效的伏笔。

### System Prompt 的“恰当高度”与仓库指令地图

Anthropic 把好的系统提示词定位在「恰当高度（Right Altitude / Goldilocks Zone）」：既不能退化成**过度硬编码的脆弱 `if-else` 规则**（稍有边界变化就失效、维护成本极高），也不能变成**假定模型天然理解业务背景的空泛口号**。它应该足够具体以提供强启发式（heuristics），又保留足够的推理弹性。

在结构组织与迭代方法上，Anthropic 建议：用 XML 标签（如 `<background_information>`、`<instructions>`）或 Markdown 标题清晰划分区块，降低模型解析边界的歧义；同时**先跑通最小可行集，再按失败模式打补丁**——这里的“最小（minimal）”不等于“越短越好”，而是完整覆盖期望行为所需的最小信息集合。先拿当前最强模型配合最小 Prompt 测试，再依据真实暴露的失败案例补充约束与示例。

这一原则在 2026 年的仓库级编码实践中被进一步印证。OpenAI 在《Harness engineering》（2026 年 2 月）中复盘了“把所有规则塞进一份庞大 `AGENTS.md`”的失败教训：巨型指令文件不仅挤占任务代码空间，还会制造**“当所有条款都标为重要时，就没有重点”**的噪声，并且迅速腐烂、无法机械校验。最终他们的做法是把 `AGENTS.md` 压缩到约 100 行，只充当**目录地图（Map）**，把真正的设计文档、架构规范与执行计划收进结构化的 `docs/` 目录，再用 Linter 和定时巡检的“文档园丁（doc-gardening）”代理保证地图与代码同步。

### 工具空间管理：从 2025 二元对立到 2026 平台原生破局

四方都认可同一个前提：**工具过多、功能重叠会让 Agent 明显变蠢**。Anthropic 提出了一个直白的自检标准——如果连人类工程师都无法明确判断某场景下该调哪个工具，就别指望模型能选对。

在 2025 年中期，当工具数量因接入大量 MCP Server 而膨胀时，**LangChain** 与 **Manus** 给出了两条看似相反、实则针对不同层的解法：

- **LangChain 的做法：对工具描述做 RAG（Select）**。在工具库极度庞大时，通过语义检索只把与当前任务最相关的少量工具描述拉进上下文（文中引用相关论文指出，这种做法可将工具选择准确率提升至 3 倍）。
- **Manus 的警告：Mask, Don't Remove**。在推理循环中途动态增删工具定义会触发两个问题：第一，多数 LLM 的工具定义序列化在上下文最前端（紧邻 System Prompt），任何增删都会直接击穿整条对话链路的 KV-Cache；第二，历史消息里还留着已被移除工具的调用记录，容易诱发 Schema 违规或幻觉调用。因此 Manus 保持前端工具定义完全不变，转而用**上下文感知的状态机 + 响应预填充（Response Prefill）/ Token Logits 掩码**约束解码。例如遵循 Hermes 格式，通过预填充 `<|im_start|>assistant`（Auto）、`<|im_start|>assistant<tool_call>`（Required）或统一前缀 `<|im_start|>assistant<tool_call>{"name": "browser_`（Specified，配合 `browser_`、`shell_` 等工具命名前缀），在不改动工具声明的前提下把可选动作收敛到当前状态允许的子集。

进入 2026 年，这一工程张力已经出现了清晰的演化分化：一方面，新一代商用推理模型出于思维链完整性考虑，大多逐步收紧甚至废弃了客户端 Assistant Message Prefill（强行传入可能触发 `400` 报错），因此 **Prefill / Logits Mask 如今主要沉淀为自托管开源模型（如 vLLM）中的高阶控制手段**；另一方面，Anthropic 在《Introducing advanced tool use》（2025 年 11 月）中把工具按需加载与编排正式下沉成了三项平台原生能力，直接化解了“装全量破上下文、动态删改破缓存”的两难：

1. **Tool Search Tool（`defer_loading: true`）**：在一个接入 GitHub、Slack、Sentry、Grafana、Splunk 的 5 服务器场景里，58 个 MCP 工具定义会先吞掉约 55K token（Anthropic 内部优化前甚至见过 134K token 的工具开销）。开启 `defer_loading: true` 后，初始仅加载约 500 token 的工具搜索器与最常用的少数核心工具，其余按需由正则或 BM25 检索动态展开 3–5 个相关工具（合计约 8.7K token，**减少 85% token 消耗**）。由于延迟工具从一开始就不在初始前缀里，**搜索加载后也不破坏前序 Prompt Caching**。Anthropic 内部评测显示，在超过 10 个工具或定义超过 10K token 的场景中，启用 Tool Search Tool 让 Opus 4 的 MCP 评测准确率从 49% 升至 74%，Opus 4.5 从 79.5% 升至 88.1%。
2. **Programmatic Tool Calling（`allowed_callers`）**：允许模型编写 Python 编排代码在沙盒容器中直接调用工具（例如用 `asyncio.gather` 并发查询 20 名员工的差旅明细与预算标准）。原始的 2,000 多条流水（200KB 数据）全部留在代码变量里汇总过滤，只有最终超标名单（1KB stdout）进入模型上下文。在复杂研究任务上，这一机制让平均 token 消耗从 43,588 降至 27,297（**下降 37%**），同时省去十几轮以上的模型往返延迟。
3. **Tool Use Examples（`input_examples`）**：JSON Schema 只能校验字段类型，却说不清日期格式、ID 规范或“优先级为 critical 时必须同时填写联系人和 SLA 升级规则”这类参数耦合。在工具定义中直接内嵌 1–5 个真实调用示例，让 Anthropic 内部复杂参数调用准确率从 **72% 提升至 90%**。

### Few-shot 示例的双刃剑

在静态 System Prompt 里，Anthropic 依然强推 Few-shot 示例：与其堆砌一长串枯燥的边界条件清单，不如精心挑选一组**多样且具代表性的典型示例（diverse, canonical examples）**，“一例胜千言”。

但 Manus 补充了一个在多轮循环中极易被忽略的陷阱——**Don't Get Few-Shotted**：语言模型是极强的模式模仿器，当上下文里连续堆满格式高度一致的历史「动作-观察」对时，这些历史记录会隐式变成强大的 Few-shot 样本，把模型锁进惯性轨道。例如在用 Manus 批量审阅 20 份简历时，模型很容易因为前几轮的相似节奏而机械重复动作，进而引发偏航、过度泛化甚至幻觉。Manus 的解法是在序列化模板、措辞与观察格式上刻意引入**小幅可控的结构化变化（controlled variation）**，打破单一模板带来的注意力惯性。

## 上下文工程的四大操作原语

把静态基座搭稳后，Agent 在循环中的每一次状态流转，都可以放进 LangChain 提出的 **Write / Select / Compress / Isolate** 四大原语来理解，并与 Anthropic、Manus 及 2026 年的平台演进一一对应：

```mermaid
flowchart LR
    Env["外部环境与文件系统"] -->|Write: 笔记、进度与文档产物| Mem["外部记忆 / 仓库 docs"]
    Mem -->|Select: Skills 三级披露与 JIT 检索| Ctx["Append-Only 活跃上下文"]
    Sys["稳定系统前缀、目录地图与延迟工具索引"] --> Ctx
    Ctx -->|"工具调用或代码编排"| LLM["LLM 推理"]
    LLM -->|保留错误轨迹与精简观察| Ctx
    LLM -->|循环调用与数据过滤| Sandbox["Programmatic 沙盒执行"]
    Sandbox -->|仅回传汇总结果| Ctx
    Ctx -->|接近预算或手动触发| Comp["Compress: 服务端压缩与可还原清理"]
    Comp --> Ctx
    LLM -->|独立探索或隔离写分支| Iso["Isolate: 子代理 / Worktree"]
    Iso -->|精炼摘要或独立 PR| Ctx
```

### 1. Write：外置写入与注意力操控

- **Scratchpads（会话内草稿本）与跨会话记忆（LangChain）**：任务进行中的中间计划、阶段结论可以通过工具写入文件，或保存在 Runtime State 的独立字段中；跨会话的长期经验（灵感源自 Reflexion 与 Generative Agents）则定期提炼持久化，避免每次从零摸索。
- **结构化笔记（Anthropic）**：无论是 Claude Code 维护的待办列表、自定义 Agent 写入的 `NOTES.md`，还是文件式 Memory Tool，核心都是在窗口外维护低开销的持久记忆。Anthropic 分享了一个非编码领域的典型例子：Claude 在玩《宝可梦》时，自主跨数千步记录精确计数（如“已在 1 号道路练级 1234 步，皮卡丘升到 8 级，目标 10 级”）、绘制探索地图与招式克制策略；即便中途重置上下文窗口，重新读取笔记就能无缝接续数小时的长程规划。
- **把文件系统当作无限上下文 + 复述操控注意力（Manus）**：
  1. **文件系统外存与可还原压缩**：大型网页和 PDF 观察极易撑爆窗口，不可逆的摘要又可能在十步之后丢失关键线索。Manus 让模型直接把文件写进沙盒并按需读取，同时保证压缩策略**可还原（restorable）**——只要上下文里保留了 URL，网页正文就可以安全丢弃；只要保留了沙盒文件路径，文档内容就可以移出窗口。
  2. **通过重写 `todo.md` 操控注意力**：Manus 处理一个复杂任务平均需要约 **50 次工具调用**，极易在中途出现目标漂移或 *lost-in-the-middle*。Agent 在推进过程中不断更新、勾选 `todo.md`，本质上是在用自然语言把全局目标**持续复述（recitation）到上下文的最末尾**，强制把计划推回模型最近的注意力焦点里。

### 2. Select：按需拉取与渐进式披露

- **从“预加载向量检索”转向 Just-in-Time（Anthropic）**：不再在推理开始前用 embedding 把一大堆文档全塞进窗口，而是只维护轻量级引用（文件路径、存储查询、URL），让 Agent 在运行时通过工具按需读取。就像 Claude Code 分析大型数据库时，会自己写定向查询、把结果落盘，再用 `head`、`tail` 局部抽样，从不把完整大对象直接吞进上下文。
- **元数据线索与混合检索边界（Anthropic & LangChain）**：目录结构（例如 `tests/test_utils.py` 与 `src/core_logic/test_utils.py` 的职责区分）、命名规范、文件大小与时间戳本身就是极高密度的筛选信号。Agent 借助 `glob`、`grep` 逐层缩小范围，同时配合少量前置静态配置（如精简后的 `CLAUDE.md` / `AGENTS.md`）兼顾首轮速度。LangChain 也提醒了两个选择陷阱：一是记忆误召回（Simon Willison 曾分享 ChatGPT 自动注入记忆中的地理位置到生图请求，让用户感觉窗口“不再属于自己”）；二是纯向量检索在大型代码库中会随规模扩大而失效（Windsurf 团队指出必须结合 AST 语义分块、`grep`/文件搜索、知识图谱与重排模型）。
- **程序性知识的渐进式披露：Agent Skills（Anthropic, 2025.10–2026）**：2025 年底起成为跨平台开放标准的 **Agent Skills**，把「渐进式披露」从代码/数据检索正式扩展到了领域工作流与操作规范（SOP）上：
  - **第一层（启动前置）**：只把每个已安装 Skill 的 YAML frontmatter（`name` 和 `description`）加载进系统提示词，提供极轻量的触发信号；
  - **第二层（按需激活）**：当模型判断当前任务匹配某个 Skill 时，才读取其完整的 `SKILL.md` 正文；
  - **第三层及以上（按需下钻与零加载执行）**：`SKILL.md` 内只通过明确指针链接更细分的参考文件（如 `forms.md`、`reference.md`）与可执行脚本；对于排序、解析 PDF 表单这类确定性操作，Agent 可以直接运行捆绑好的 Python 脚本获取结果，既不把脚本代码也不把原始 PDF 塞进上下文。

### 3. Compress：压缩裁剪与服务端原生化

当对话轮次确实逼近窗口上限时，需要在“丢掉什么”和“保留什么”之间做精细裁剪：

- **由全量压缩到轻量清理（Anthropic）**：Claude Code 在触发压缩时会保留架构决策、未解决的 bug、实现细节以及最近访问的 5 个文件，丢弃冗余过程。但在实践中，**工具结果清理（Tool Result Clearing）**才是最安全、见效最快的轻量压缩手段——历史深处已经消费过的原始工具返回值，几乎没有保留原样的必要。调优压缩 Prompt 时，Anthropic 建议拿复杂真实轨迹反复测试：**先追求高召回（Recall）**确保不漏掉后文才显露价值的隐蔽细节，**再迭代收敛精确率（Precision）**挤掉水分。
- **摘要压缩 vs 启发式裁剪（LangChain & Cognition）**：LangChain 区分了基于 LLM 的 Summarization（如 Claude Code 在窗口占满约 95% 时自动压缩、或对高消耗搜索结果做单步后置摘要）与基于规则或专用小模型的 Trimming（如直接截断旧消息，或使用如 Provence 这类训练好的 QA 上下文剪枝器）。Cognition 则进一步投入工程精力，在动作历史与交接边界微调专门的压缩模型来提取关键事件与决策。
- **与 KV-Cache 协同（Manus）**：频繁在循环中途改写历史消息会破坏前缀缓存，因此不要每走一步就“顺手改写历史”，日常优先靠可还原的文件引用瘦身，把重度的全量摘要留到真正接近上下文预算上限或阶段边界时再触发。
- **2026 年的服务端原生 Compaction**：到 2026 年，压缩能力正从应用层手写轮询脚本下沉为模型平台 API 原语。以 Claude Platform 文档中的 Compaction 能力为例，除达到阈值自动触发外，还提供了**按需压缩（On-demand Compaction，`compact-2026-09-04`）**：应用可以在关键节点请求服务端生成签名摘要块，并支持**原字保留最近若干轮对话与思维链（preserved thinking）**，甚至在后台异步执行压缩而不阻塞当前对话流；若只需按规则清除过时工具结果或思考块，也可直接配合规则化的 Context editing 接口处理。

### 4. Isolate：上下文隔离

隔离的核心目的，是不让局部高噪声的中间过程污染主推理线程：

- **子代理上下文隔离（Anthropic）**：主 Agent 只维护高层规划与全局综合，把深度检索或排查拆给拥有干净独立窗口的子 Agent。子 Agent 可能在内部消耗数万 token 翻查资料，但最终只向上汇报一份 **1,000–2,000 token 的高密度摘要**。当然，隔离也有代价：Anthropic 在其多智能体研究系统的报告中披露，多代理模式的总体 token 消耗最高可达常规对话的 **15 倍**。
- **环境沙盒隔离（LangChain & Programmatic Tool Calling）**：以 HuggingFace 的 `CodeAgent` 为首的沙盒隔离模式，如今已被 Anthropic 的 Programmatic Tool Calling 推进为主流 API 能力——图像、音频、海量表格或上千条接口响应直接保存在沙盒代码运行时变量里，只把关键标量或聚合输出回传给模型。
- **Runtime State Schema 隔离（LangChain）**：在编排层（如 LangGraph）显式定义状态 Schema，把完整抓包、中间日志等放在状态对象的不暴露字段中，每一步节点只挑选当前推理所需的字段投影给模型。

## 架构交锋：Anthropic 的“子代理隔离” vs Cognition 的“别做多 Agent”

初读 2025 年那批奠基文章时，最容易产生困惑的地方在于：Anthropic 明确把“子代理架构”列为长程任务的三大核心方案之一，而 Cognition 的 Walden Yan 却专门写了一篇《Don't Build Multi-Agents》。两家都在一线做出顶级产品的团队，真的在彼此否定吗？

把 Cognition 的论证拆开来看，就会发现两者的边界其实严丝合缝。Cognition 提出了两条上下文工程的第一性原理：

1. **原则一：共享上下文，且共享完整的 Agent 轨迹，而不只是孤立的消息（Share context, and share full agent traces）**。如果主代理把“仿写一个 Flappy Bird 游戏”拆成子任务 1（背景与绿色水管）和子任务 2（上下移动的小鸟）并行派发，哪怕把原始需求文本复制给子代理，子代理依然看不到主代理在拆解任务前的多轮沟通与工具探索轨迹，结果可能做出“超级马里奥画风的背景 + 毫无游戏感的写实小鸟”。
2. **原则二：动作携带隐性决策，相互冲突的决策会产生糟糕的结果（Actions carry implicit decisions, and conflicting decisions carry bad results）**。并行干活的子代理彼此看不到对方的每一步操作，各自基于未事先写死的隐含假设动手写代码，最终合在一起就会爆发风格、接口或状态管理冲突。Cognition 甚至举了 2024 年流行过的“大模型输出修改说明 + 小模型 Edit Apply 改写文件”的反例：即便只是把“决策修改”和“执行修改”拆给两个模型，微小的指令歧义也足以导致改错代码，最终业内收拢回单个模型一次完成。

那么，为什么 Cognition 在同一篇文章里又专门点名肯定了 **2025 年中期 Claude Code 的子代理设计**？原因在于**读写权限与并发边界的克制**——当时 Claude Code 派生的子任务代理**不并行跑写操作，通常只用来回答一个边界清晰的问题（只读调研）**。这样既享受了“把数万 token 的搜索噪音隔离在主线程之外”的好处，又因为子代理不独立做写入决策，完美规避了隐性决策冲突。

### 2026 年的演进：Worktree 隔离与 Agent Teams

进入 2026 年后，Coding Agent 并没有停在“只读子代理”，而是通过更强硬的工程隔离机制解锁了受控的并行写能力，同时并没有推翻 Cognition 的第一性原理：

1. **Git Worktree 物理隔离**：以 Claude Code（支持 `--worktree` 与 `/batch` 并行拆分）和 OpenAI Codex 为代表，每个并行任务不再共用同一个工作目录，而是拥有各自独立的 Git Worktree 与分支（OpenAI 甚至为每个 worktree 独立拉起可运行的应用实例与临时可观测性栈）。同一文件被多个 Agent 静默覆盖的问题被文件系统隔离直接消灭。
2. **Claude Code Agent Teams（实验模式）**：不同于只向父代理汇报结果的普通子代理，启用 `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` 后，多个独立上下文窗口的 Claude 实例可以共享任务板（带依赖关系）并**点对点直接通信（peer-to-peer messaging）**——适合并行代码审查、多假设竞争式排错，以及前端/后端/测试分属明确所有权的新模块开发。
3. **单线程原则的边界依然成立**：即便在 Claude Code 官方的 Agent Teams 文档中，也明确警告并行团队会显著推高 token 成本与协调开销——**对于强依赖的顺序任务、同文件修改或接口高度耦合的局部重构，单线程会话或轻量只读子代理依然更稳妥、更高效。**

| 任务特征 | 典型场景 | 推荐架构 | 原因与上下文策略 |
| --- | --- | --- | --- |
| **高耦合写操作** | 跨模块重构、同文件连续修改、强依赖功能开发 | **单线程线性 Agent + 压缩 / 进度笔记** | 动作之间存在强隐性依赖，必须共享连续轨迹，避免平行写入冲突 |
| **宽广只读探索** | 跨文档/代码库深度调研、并行多源信息核验 | **主代理统筹 + 只读子代理隔离** | 各分支彼此独立且只产摘要，隔离海量检索噪音，主线程保持高信噪比 |
| **边界清晰的并行写 / 竞争排错** | 批量独立迁移、分属不同文件的模块开发、多假设验证 | **Git Worktree 隔离并行 / Agent Teams** | 通过独立分支或严格文件所有权避免写冲突，配合共享任务板或点对点对齐假设 |
| **重计算 / 大介质** | 数据清洗、报表聚合、多模态文件处理 | **单线程 Agent + 代码沙盒 / PTC** | 用沙盒变量承载大对象，不让原始负载进入任何模型的上下文窗口 |

## 从上下文工程走向 Harness Engineering（2026 年的新边界）

如果说 2025 年大家还在琢磨“如何把当前窗口里的 token 安排好”，那么 2025 年底至 2026 年的共识已经再往前推了一步：**$\text{Agent} = \text{Model} + \text{Harness}$**。模型提供基础推理能力，而包裹在模型外层的 **Harness**（环境脚手架、权限边界、上下文注入机制、外部产物与自动验证闭环）决定了 Agent 能否真正可靠地跨小时、跨天运行。

四篇 2025.11–2026.04 的代表性工程文章，把这套“外围操作系统”拼出了清晰轮廓：

### 1. 跨会话“换班问题”（Anthropic, 2025.11《Effective harnesses for long-running agents》）

Anthropic 指出，即便开启了服务端或客户端 Compaction，单独一个循环在复杂项目上依然会在两处翻车：要么试图“一次写完整个应用”，结果在上下文耗尽时留下半成品烂摊子；要么看到已有部分进展，就过早宣布整个项目已经完工。根因在于**长程任务本质上是跨越多个离散上下文窗口的“轮班交接（shift-change problem）”**。

他们的解法是把系统拆成职责极度清晰的**两段式 Harness**：
- **Initializer Agent（仅首轮运行）**：负责搭好后续所有“接班代理”赖以生存的脚手架——启动脚本 `init.sh`、进度日志 `claude-progress.txt`、初始 Git 提交，以及一份把需求展开为 200 余项端到端验收条目的结构化清单 `feature_list.json`（全部初始化为 `"passes": false`；特意选用 JSON 而非 Markdown，因为模型更不容易误删或随意改写 JSON 结构）。
- **Coding Agent（后续每一轮运行）**：每次从干净窗口启动，固定执行“看当前目录 `pwd` $\rightarrow$ 读 `claude-progress.txt` 与 `git log` $\rightarrow$ 跑 `init.sh` 并通过浏览器自动化工具做一次端到端冒烟验证 $\rightarrow$ 只挑一个未完成特性实现 $\rightarrow$ 验证通过后写 Git commit 与进度更新”。

### 2. 前馈 Guides 与反馈 Sensors（Thoughtworks / Martin Fowler, 2026.04）

Thoughtworks 杰出工程师 Birgitta Böckeler 在《Harness engineering for coding agent users》中给出了一个极简而有力的控制论模型，把杂乱的外围工程收敛为两个维度：

- **方向维度**：**Guides（前馈引导）**在 Agent 行动*之前*提高一次写对的概率（如规范文档、Skills）；**Sensors（反馈传感）**在 Agent 行动*之后*捕获偏差并驱动自修正（如测试、Linter、Code Review）。没有 Sensors 的 Harness 会反复犯错却不自知，没有 Guides 的 Harness 则会浪费大量试错 token。
- **执行维度**：**Computational（确定性 CPU 工具）**——单元测试、类型检查、ArchUnit 类结构边界测试，毫秒级完成、结果确定；**Inferential（概率性 GPU 推理）**——`AGENTS.md`、Skills、AI 代码审查，成本更高但能处理语义判断。

这也直接点明了两个概念的关系：**上下文工程，正是把 Guides 与 Sensors 的信号准确投递进模型工作记忆的工程机制**。

### 3. 环境可读性与反馈闭环的量化证据（OpenAI & LangChain, 2026.02）

- **OpenAI Codex 的百万行零手写实验**：OpenAI 团队用 5 个月、以 3 名（后增至 7 名）工程师驱动 Codex，在**零手写代码**的前提下交付了约 100 万行代码与约 1,500 个 PR（人均 3.5 PR/天）。核心经验只有一句话——**让整个系统对 Agent 可读（Agent legibility）**：任何停留在 Slack 聊天或 Google Docs 里的决策对 Agent 来说都等于不存在，必须沉淀进 Git 仓库；为每个 worktree 提供可启动应用、Chrome DevTools Protocol（DOM 快照与截图）以及本地 LogQL/PromQL 观测栈，让 Agent 能自己复现 bug 和验证性能指标（如启动耗时 $< 800\text{ms}$）；用定制 Linter 强约束单向分层架构（`Types -> Config -> Repo -> Service -> Runtime -> UI`），而且**直接把修复指令写进 Linter 的报错信息里**，使其成为自动注入上下文的纠偏提示；外加定期后台跑的“垃圾回收”代理专门清理代码熵增与 AI slop。
- **LangChain 的不换模型提分实验**：在《Improving Deep Agents with harness engineering》中，LangChain 团队**锁定底层模型 `gpt-5.2-codex` 完全不变**，仅通过打磨 Harness，就把 `deepagents-cli` 在 Terminal Bench 2.0 上的得分从 **52.8% 提升到 66.5%（+13.7 分，排名从 Top 30 跃升至 Top 5）**。真正带来跃升的手段极其具体：
  - `LocalContextMiddleware`：启动时自动注入当前工作目录树与可用工具路径，减少开局盲目探索的出错面；
  - `PreCompletionChecklistMiddleware`：在 Agent 准备退出前强制拦截，核对是否真正针对原始任务要求跑过验证测试（避免模型“自己看了一眼代码觉得没问题就收工”）；
  - `LoopDetectionMiddleware`：追踪对同一文件的连续编辑次数，达到阈值后注入“考虑换个思路”的提示，打断局部死循环（doom loop）；
  - 推理预算分配（Reasoning Sandwich）：把高推理算力（`xhigh`）集中花在开局规划与收尾验收，中间实现降为 `high`（全程死磕 `xhigh` 反而因超时只拿 53.9%）；
  - **Trace Analyzer Skill**：将 LangSmith 失败轨迹分析本身做成可复用 Skill，用并行分析代理批量归因失败模式并反向迭代 Harness。

> [!TIP] 三层工程职责一句话区分
> **Prompt Engineering** 决定模型“怎么理解任务”；**Context Engineering** 决定模型“这一步看到什么信息”；**Harness Engineering** 决定“运行环境如何前馈引导、物理隔离、自动验收并把失败信号送回上下文”。

## 容易被忽略的三条生产级工程铁律

无论工具和 Harness 如何演进，Manus 与 LangChain 强调的三条底层工程铁律在 2026 年依然成立：

### 1. 围绕 KV-Cache 设计上下文（Manus）

在 Manus 看来，如果只能选一个衡量生产级 Agent 的核心指标，那就是 **KV-Cache 命中率**。以 2025 年中 Claude Sonnet 的计价为例，命中缓存的输入 token 价格是 **0.30 USD/MTok**，未命中则是 **3 USD/MTok**——整整 **10 倍的成本差距**，还不算首字延迟（TTFT）的剧烈波动。进入 2026 年，主流平台陆续提供了顶层 Automatic Caching 与更长（如 1 小时滑动续期）的缓存 TTL，降低了手动插入 `cache_control` 断点的繁琐度，但保住缓存命中率的四条基础约束并未改变：

1. **保持提示词前缀绝对稳定**：由于自回归模型的因果注意力机制，前缀哪怕改动 1 个 token，从该位置往后的全部缓存都会瞬间失效。最常见的线上反模式就是在 System Prompt 开头注入精确到秒的动态时间戳。
2. **上下文严格 Append-Only 且序列化确定**：不要原地修改历史动作或观察；特别要注意某些编程语言的 JSON 序列化库不保证对象键（key）顺序稳定，键序抖动会悄无声息地击穿缓存。
3. **合理安排缓存断点或开启自动缓存**：接入商用 API 时尽量把稳定前缀（系统提示词、核心工具、长期不变的项目指南）集中放置在最前端，并善用平台自动缓存或至少覆盖系统提示词末尾的显式断点；按需搜索到的延迟工具只在命中后追加，以免提前污染前缀。
4. **自部署集群的路由一致性**：使用 vLLM 等框架自建推理时，不仅要开启 prefix/prompt caching，还必须通过 Session ID 做粘性路由，把同一会话的连续请求发往同一个计算节点。

### 2. 保留错误轨迹，不要抹掉失败（Manus）

Agent 跑几十步不可能不犯错——工具超时、语法报错、环境异常是常态。许多开发者出于直觉会在报错后回滚历史、清理现场再静默重试。但 Manus 的经验恰恰相反：**Keep the Wrong Stuff In**。

抹掉失败等于抹掉了证据。把失败的动作连同报错信息、堆栈轨迹一起留在上下文里，模型就能依据真实观察隐式更新先验分布，主动避开刚才踩过的坑。真正的智能体能力不仅体现在顺风局一次成功，更体现在看见报错后的自我修正。

### 3. 先建可观测性与评测闭环（LangChain）

上下文工程与 Harness 调优都不是一劳永逸的玄学调参。在引入摘要压缩、记忆检索或子代理拆分之前，务必先做好两件事：一是通过追踪系统（如 LangSmith 或自研 Trace 面板）拆解每一步的 token 构成与缓存命中情况，看清瓶颈究竟出在工具定义、历史膨胀还是单次工具返回；二是建立稳定的回归评测集，甚至像 LangChain 那样把失败轨迹归因封装成自动化分析流，量化每一次改动的真实收益，避免“主观感觉更聪明、实际指标在退化”。

## 2026 版 Agent 上下文与 Harness 工程自检清单

在设计或重构一个生产级 Agent 系统时，可以按下面 7 个检查点逐一核对：

1. **系统提示词与指令地图**：System Prompt 是否处于“具体启发式 + 保留弹性”的恰当高度？仓库级的 `AGENTS.md` / `CLAUDE.md` 是否保持为精炼的目录地图，把细则放进可按需读取的结构化文档或按 Skill 触发？
2. **KV-Cache 与工具装配**：前缀里是否混入了动态变量？JSON 键序是否固定？工具超过 10 个或定义超过 10K token 时，是否启用了 `defer_loading` 按需发现（或自托管场景下的 Logits 掩码），以及面向批量数据处理的编程式工具调用（PTC）？
3. **按需检索与外部存储**：大文档、长列表和全量日志是否外置到了文件系统或代码沙盒，只把路径、查询或小样本拉入上下文？是否采用了可还原的外部引用策略与分级披露的 Agent Skills？
4. **长程压缩与跨窗交接**：是否优先做了零风险的过期工具结果清理或平台原生 Compaction？需要跑跨小时/跨天任务时，是否配套了结构化进度清单（如 JSON 验收表与进度日志）来做跨窗口干净交接？
5. **错误与惯性管理**：工具报错后是否保留了错误观察让模型自我纠偏？面对批量重复任务时，是否通过格式微调防止模型被历史记录“Few-shot 锁死”？
6. **隔离边界**：只有当子任务属于独立只读调研、高噪声数据处理或已做好 Git Worktree / 文件所有权物理隔离时才并行拆分；强耦合的写任务是否收敛在连续上下文的单一执行流中？
7. **前馈与反馈闭环**：是否同时配置了低成本确定性校验（类型检查、结构 Linter、自动化测试）与退出前自检钩子，并把可指导模型自修正的报错信息直接送回上下文？

## 参考来源

**2025 奠基四篇**

- Anthropic: [Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)
- Manus (Yichao 'Peak' Ji): [Context Engineering for AI Agents: Lessons from Building Manus](https://manus.im/blog/Context-Engineering-for-AI-Agents-Lessons-from-Building-Manus)
- LangChain: [Context Engineering](https://www.langchain.com/blog/context-engineering-for-agents)
- Cognition (Walden Yan): [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents)

**2025.10–2026 演进与延伸**

- Anthropic: [Equipping agents for the real world with Agent Skills](https://www.anthropic.com/research/equipping-agents-for-the-real-world-with-agent-skills)
- Anthropic: [Introducing advanced tool use on the Claude Developer Platform](https://www.anthropic.com/research/advanced-tool-use)
- Anthropic: [Effective harnesses for long-running agents](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents)
- OpenAI (Ryan Lopopolo): [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/)
- LangChain (Vivek Trivedy): [Improving Deep Agents with harness engineering](https://www.langchain.com/blog/improving-deep-agents-with-harness-engineering)
- Martin Fowler (Birgitta Böckeler): [Harness engineering for coding agent users](https://martinfowler.com/articles/harness-engineering.html)
- Claude Platform Docs: [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction)
- Claude Code Docs: [Orchestrate teams of Claude Code sessions (Agent Teams)](https://code.claude.com/docs/en/agent-teams)
