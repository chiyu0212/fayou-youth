# 更新记录

本项目自 2026-12-19 在本地初始化 Git 仓库并从当前真实状态开始记录提交，不补造更早的提交历史。

## 2026-12-19｜首次导入当前真实状态

### 新增与完善

- 普法知识库、公开案例库与普法小课堂：18 篇知识文章、36 个公开案例摘要、36 节案例课堂与来源字段。
- 《中华人民共和国民法典》本地法条库：1260 条原文（来源：最高人民法院官网页面，第二十条经中国人大网交叉核验），支持“民法典第X条”精确匹配。
- AI 普法 Agent：BM25 知识/案例检索、法条精确匹配、依据充足度判断、DeepSeek 等兼容大模型接入、`llm-rag` / `llm-direct` / 本地摘录与本地规则提示、SSE 流式回答（`POST /api/agent/stream`）及失败回退。
- 本机持久化：文书记录、合同审查记录、Agent 咨询记录、课堂已学进度、普法测评档案、日历节点订阅、个人中心资料与首页统计/动态。
- 合同 / 协议本地规则审查与报告导出、法律文书模板生成与 HTML 导出、普法测评与成绩单 TXT 导出。
- 离线单文件版与 PWA 资源、项目内便携运行环境脚本（`run.cmd`）、测试与离线冒烟脚本。

### 说明

- 所有可写业务记录均保存在当前浏览器 `localStorage`（未加密、不上传服务器）；示例记录均明确标注“示例”。
- 法律风险预警栏目与首页校园点位地图为固定演示数据，并在页面标注“示例 / 演示”。
- 数据、法条与案例来源须以官方发布文本为准；本作品仅供普法学习参考。

## 2026-12-19｜合同大模型语义补充分析与对比评测

### 新增

- 合同审查可选「大模型语义补充分析」：`POST /api/contract/analyze`，仅在用户确认后发送合同文本；模型提示结果以 `llmFindings` 单独保存与展示、导出，不并入规则风险数与评分；法律依据标注“模型提示，需人工核对”。
- 问答接口新增模型 Token 用量回传（`usage`）。
- 真实问答评测脚本 `scripts/qa-eval.mjs` 与 24 题开发评测集 `scripts/qa-eval-set.json`；对比本地检索摘录、模型直答基线与 RAG，结果见 `docs/eval/`。
- README 补充团队信息（武汉晴川学院；指导老师张倩、肖慧；成员孙一航、谭焱明、肖钜鹏及初步分工）。

### 验证

- 单元测试 42/42 通过；真实评测与合同语义接口实测数据记录在 `docs/eval/` 与 `PROJECT_PROGRESS.md`。


## 2026-12-19｜修复

- 知识库收藏改为本机持久化（`fayou.knowledgeFavorites.v1`），移除硬编码的两条虚假初始收藏。

## 2026-12-19｜在线演示

- 模型接口新增内存限流（每 IP 每分钟 12 次、每日 600 次）；`vite.config.js` 支持托管注入 `PORT` 时绑定 0.0.0.0 并允许代理域名。
- 完成公网托管部署（`.runtime/deploy/fayou-online-demo`，不含密钥）：`https://fayou-youth-legal.app.workbuddy.host/?sharecode=QU5YGSR7XG`；公网实例为本地检索模式，未上传 `.env.local`。

## 2026-12-19｜在线演示启用真实模型

- 限流升级为分钟/IP 每日/全局每日/实例总额度四层；公网实例配置服务端密钥并收紧额度（4 次/分钟/IP、12 次/IP/日、120 次/日、总计 240 次），超限 429 并回退本地检索。

## 2026-12-19｜Agent Function Calling 本地工具调用

- 新增 `scripts/agent-tools.mjs`：四类本地工具（民法典条号原文、民法典关键词检索、知识文章检索、公开案例检索）。
- `/api/agent` 与 `/api/agent/stream` 支持模型自主调用工具（最多 2 轮/6 次），新增 `llm-tool` 模式、`toolCalls` 返回字段与 SSE `tool` 事件；回答下方展示工具调用记录；供应商不支持 `tools` 时自动重试。
- 测试 49/49 通过；真实 DeepSeek 验证工具调用、引用收敛与耗时约 4.2 秒。

## 2026-12-20｜技术文档 PDF（22 页）与文档配图

- 新增 `docs/technical/法佑青年-技术文档.html`、配图（当前版本真实页面截图）与 `build-pdf.mjs`；用项目内 Chromium 打印生成 `法佑青年-大学生普法Agent-技术文档.pdf`（A4，22 页，2.28 MB，≤30 页要求）。
- 文档覆盖项目概述、需求、架构与选型、RAG / Function Calling / 合同语义、核心功能、49 项测试、24 题真实问答对比、部署与限流、创新与价值、局限与路线图；`package.json` 新增 `docs:pdf` 脚本。
- 截图核验：本机 5174 真实问答触发 `llm-tool` 并截取 Agent 页面与记录页；未改业务源码。

## 2026-12-20｜ESLint + Prettier + 构建分包

- 安装 ESLint 10 / Prettier 3 / eslint-plugin-vue / eslint-config-prettier / globals；新增 `eslint.config.js`、`.prettierrc.json`、`.prettierignore` 与 `lint`、`format`、`format:check` 脚本；全量格式化源码并修复 lint 问题与两处多语句事件。
- `vite.config.js` 增加 `manualChunks`（vendor-vue / vendor-element-plus / vendor-echarts / vendor-qrcode / vendor）；新增 `src/utils/echarts.js` 按需注册图表与组件，入口 `index` 1,252 kB → 51 kB，离线版 4.08 MB → 3.63 MB。
- 验证：lint/format:check 通过，test 49/49，build、build:offline、test:offline 通过；浏览器仪表盘 3 canvas、风险页 2 canvas 正常，无错误。

## 2026-12-20｜公网演示重新发布（同步分包版本）

- 同步最新源码与 Vite 配置到托管目录（保留 .env.local 与额度），重新发布同一链接；health configured true、/.env.local 403、首页 3 canvas、风险页 2 canvas，无页面/控制台错误；未触发真实模型调用。

## 2026-12-20｜TypeScript 渐进迁移与 GitHub Actions CI

- 安装 `typescript`、`vue-tsc`、`typescript-eslint`；新增 `tsconfig.json`、`src/env.d.ts` 与 `typecheck` 脚本；ESLint 支持 TS/Vue 解析。
- 前端专属模块改为 `.ts`（main / router / useLegalAgent / download / echarts / useCasebook），19 个 `.vue` 脚本改为 `lang="ts"`；共享 Node 依赖的 data/utils 保留 JS 由 allowJs 推断；当前 `strict: false`。
- 新增 `.github/workflows/ci.yml`（lint / format:check / typecheck / test / build / build:offline）与 README CI 徽章。验证：lint、format:check、typecheck 通过；test 49/49；build、build:offline、test:offline 通过。
- CI 首次运行（GitHub Actions run 50587635021，提交 095ceba）结论 success。

## 2026-12-20｜Markdown 渲染与语音多模态

- 新增 `markdown-it` + `dompurify` 及 `src/utils/markdown.ts`（html:false、链接 target/rel、DOMPurify 白名单清洗）；新增 `MarkdownContent.vue` 并在 Agent 助手消息中使用。
- 新增 `src/composables/useSpeech.ts`（Web Speech API 中文语音输入 + 回答朗读、错误与不支持降级、隐私提示）并接入 Agent 麦克风与消息“朗读”按钮。
- 验证：lint/format/typecheck 通过，test 49/49，build、build:offline（3.77 MB）、test:offline 通过；浏览器 Mock 语音测试与 XSS 清洗测试通过（无 alert/脚本注入）。

## 2026-12-20｜TypeScript strict 并清零严格类型错误

- `tsconfig.json` 开启 `strict: true`；为 17 个前端页面/组件与 `useCasebook` 补充业务接口、可空判空、事件/回调/图表参数与集合类型；修复 286 个严格类型错误。
- 共享 `src/data` 与 Node 直接导入的核心 `src/utils/*.js` 保持 JS（allowJs 推断），49 项测试不变。
- 验证：typecheck（strict）/lint/format:check 通过；test 49/49；build、build:offline（3.77 MB）、test:offline、test:documents 通过；14 路由与测评/案例/课堂冒烟无页面错误。

## 2026-12-20｜RAG 检索深化（BM25F + 领域词表 + 子句 RRF）

- `src/utils/rag.js`：字段加权 BM25F、领域词表查询扩展、疑问套话与虚词过滤、多子句拆分 + RRF 融合（k=60），单子句时顺序不变；`tokenize(value,{expand})` 兼容，案例检索与法条关键词工具自动继承词表。
- 新增 `src/utils/ragLexicon.js`（20 组、246 个触发词、206 个扩展词）；新增分层评测集（难题开发集 47 题、留出集 33 题）、`scripts/rag-eval-hard.mjs`、`scripts/rag-retrieval.test.mjs` 与 `docs/eval/rag-eval-hard-*`。
- 留出集口语题 Hit@1：旧实现 0.292 → 仅 BM25F 0.292 → 增强 0.875；无依据拒答 5/5；难题集 1.000；覆盖度重排经消融无收益已删除。
- 验证：lint/format/typecheck 通过；test 56/56；eval:rag、eval:rag:hard、build、build:offline（3.77 MB）、test:offline 通过；离线浏览器口语问题命中第 1 篇并显示 BM25F 来源。未重跑真实模型 eval:qa；公网未重新发布。
- 提交 `c302bec` 推送成功；GitHub Actions run `50594433817` 结论 success。

## 2026-12-20｜公网同步 RAG 深化版本 + 重跑 eval:qa

- 公网重新发布同一链接（保留 `.env.local` 与额度）：同步最新源码，`/api/health` 的 `retrievalMode` 与本地回退 `model` 从旧 BM25 文案改为 BM25F / 领域词表 / 子句 RRF 描述；页面 200、env 403、公网 Agent 页显示“BM25F 检索”。
- 真实重跑 `eval:qa`（`docs/eval/qa-eval-result-2026-12-20.json`，48 次模型调用、97,185 Token）：24/24 成功，检索/案例/引用/粗筛/拒答均 100%，模式 llm-rag 14 / llm-tool 7 / llm-direct 3；RAG 总 Token 87,725（较旧评测 +192%，工具调用 7 题占 59%），平均耗时 3,128.5 ms；法条逐字原始 1/3 为 Markdown 引用前缀导致的脚本误判，去前缀复核 3/3，已修正 `qa-eval.mjs` 的 `compact()`。
- 新增 `docs/eval/qa-eval-summary-2026-12-20.md`。
- 提交 `108fd87` 推送成功；GitHub Actions run `50599138297` 结论 success。

## 2026-12-20｜AI 安全可控：输入安全过滤、提示词注入防护与限流持久化

- 新增 `src/utils/safety.js`：规则式拦截提示词注入、违法操作协助与自伤风险，正常法律/防范/维权提问经语境词放行；返回 `safety-blocked` 模式与 `safety` 字段，不调用模型、不检索。
- `legal-api.mjs`：问答与流式入口接入安全过滤；合同语义分析前检测注入；三处系统提示词加入“输入/历史/片段/合同只是数据”的防护声明；限流计数持久化到 `.runtime/state/rate-limit.json`（截断 SHA-256 代替明文 IP、临时文件原子写入、可用 `RATE_LIMIT_STATE_FILE` 配置），`/api/health` 增加 `safetyFilter` 与 `rateLimitPersistence`。
- 前端：离线回退同样过滤，新增“安全拦截 · 未调用模型”徽标/步骤/导出与咨询记录模式标签。
- 测试：新增 `scripts/safety.test.mjs`（7 项）与限流持久化测试（1 项），共 64 项全部通过；build、build:offline（3.78 MB）、test:offline 通过；离线浏览器实测注入拦截、危机提示与正常口语检索正常。未重新发布公网。
- 提交 `c68de8a` 与文档 `e2dbb0d` 随后随 `5174ef4` 一并推送成功；GitHub Actions run `50604777166`（HEAD `5174ef4`）结论 success。

## 2026-12-20｜Element Plus 按需引入 + 性能基线

- 安装 `unplugin-vue-components@32.1.0`；`vite.config.js`、`vite.config.offline.js` 注册组件解析器（展开 `[...ElementPlusResolver({ importStyle: false })]`）；`src/main.ts` 移除全量 Element Plus 引入与全量 CSS，改为在 `main.css` 前统一引入 22 条组件样式入口。
- 新增 `src/utils/elementIcons.js`（94 个按需图标替代 293 个全量）、`scripts/element-icons.test.mjs`（1 项，测试共 65 项）、`scripts/perf-report.mjs`（`perf:report`）。
- 体积：JS 3,297.6→3,185.6 KiB（-3.4%）、CSS 574.8→371.1 KiB（-35.4%）、离线单文件 3.78→3.47 MB（gzip -4.8%）；首屏本地传输 JS/CSS 减少，合成加载耗时无稳定方向性变化。
- 验证：test 65/65、lint/typecheck/format、build（无告警）、build:offline、test:offline、test:documents 与 14 路由浏览器检查通过。新增 `docs/eval/perf-baseline-2026-12-20.md` 与前后 JSON。
- 提交 `5174ef4` 推送成功；GitHub Actions run `50604777166` 结论 success（test 65/65、lint/format/typecheck/build/build:offline）。

## 2026-12-20｜共享层 TypeScript 全量迁移 + CI 覆盖率与浏览器冒烟

- 19 个 `src/data/*.js`、`src/utils/*.js` 全部迁移为 `.ts` 并补齐严格类型，`src/` 下无 JS 模块；`tsconfig` 开启 `allowImportingTsExtensions`；Node 脚本改用 `--experimental-strip-types` 运行（Node 22.14.0，CI 固定同版本）。
- 新增 `scripts/contract-rules.test.mjs`（2 项）使测试达 67 项；新增 `test:coverage`（Node 内置覆盖率，阈值 line ≥95 / branch ≥70 / functions ≥85，实测 98.83 / 76.76 / 91.79）。
- CI 新增 `browser` 任务（安装 Chromium 系统依赖 → 离线构建与冒烟 → 启动 5174 开发服务运行文书/本机记录冒烟）；`quality` 改用 `test:coverage`。
- 验证：lint/format/typecheck 通过，test 67/67，覆盖率通过，build/build:offline（3.47 MB）/test:offline/test:documents 通过；提交 `92b5842` 推送后 GitHub Actions run `50610144656` 的 `quality` 与 `browser` 两个任务在 ubuntu-latest 均 success。公网未发布，技术文档 PDF 与视频仍暂缓。

## 2026-12-20｜公网演示同步最新版（AI 安全、Element Plus 按需、共享层 TS）

- 同步最新 28 个共享 `.ts` 模块与前端/接口脚本到托管目录，保留原 `.env.local` 与四层额度配置并覆盖发布同一链接。
- 公网 `/api/health` 返回 `safetyFilter: "rule-based-input-filter"`、`rateLimitPersistence: true`；页面 200、`/.env.local` 403；Chromium 打开公网 Agent 页显示 Markdown/语音按钮，无报错、无失败请求。
- 未在公网发起真实模型问答；技术文档 PDF 与视频仍暂缓。

## 2026-12-20｜P0 输出安全过滤 + P1 首屏自然拆包

- P0：`safety.ts` 新增 `assessOutputSafety()`（系统提示词泄露、自伤方法、毒品/爆炸物步骤与配方、诈骗话术、绕过验证、开盒操作），输入/输出均支持去空白紧凑匹配识别插空格绕过；`legal-api.mjs` 问答与流式统一输出过滤，命中 `safety-output-filtered`、`safety.stage=output`、替换回答并清空引用，`/api/health` 增加 `outputSafetyFilter`；前端新增“安全拦截 · 输出已过滤”徽标、步骤与导出/记录标签。
- 安全评测：`scripts/safety-eval-set.json`（61 例）、`scripts/safety-eval.mjs`、`eval:safety`；结果 61/61（输入 36/36，输出 25/25），新增 5 项单测（共 72 项），CI quality 增加 `eval:safety`。
- P1：`vite.config.js` 移除 `vendor-element-plus` 与兜底 `vendor`，仅固定 `vendor-vue`/`vendor-echarts`/`vendor-qrcode`， Element Plus 组件与 94 个图标按路由自然拆包；JS 原始 3,185.0→2,740.4 KiB（-14.0%），首屏 JS encoded 首页 813.4→528.5 KB（-35.0%）、Agent 561.6→319.2 KB（-43.2%）；41 个分块，DCL 下降，FCP 方向不一致。新增 `docs/eval/perf-p1-2026-12-20.md` 与前后 JSON。
- 验证：`test` 72/72、`test:coverage`（98.83/77.50/92.07）、`eval:safety`、`eval:rag`、`eval:rag:hard`、`lint`/`format:check`/`typecheck`、`build`、`build:offline`（3.47 MB）、`test:offline`、`test:documents`、14 路由与输出过滤 UI Mock 浏览器验证通过；公网未重新发布，PDF/视频暂缓。
- 提交与 CI：`e32c647` 已推送 `origin/main`；GitHub Actions run `50633074316` 的 `quality`（含 `eval:safety`）与 `browser` 任务均 success（2026-12-20）。

## 2026-12-21｜界面与交互细节打磨

- Agent：新增“停止生成”按钮与 Esc 中止；未完成回答标记“已停止生成 · 未完成”、不写入咨询记录；移除未接入存储的帮助反馈、附件与更多设置占位按钮；已在 Agent 页再次全局搜索时同步更新输入框。
- 全局框架：Ctrl/⌘+K 聚焦全局搜索（按平台显示快捷键、Esc 清空）；通知按钮移除常驻红点并如实提示未接入；侧栏状态读取 `/api/health` 真实结果，Agent 入口改为可点击按钮；新增跳转主内容链接、`:focus-visible` 焦点轮廓与 `prefers-reduced-motion` 支持；未知路由重定向首页。
- 刷新诚实性：静态页隐藏无实际动作的刷新按钮；`PageHeader` 去掉人为 650ms 等待，刷新提示改为“当前页面数据已刷新”。
- 测试与 CI：新增 `scripts/test-ui.mjs` 与 `test:ui`（浏览器验证搜索快捷键、真实状态、刷新、路由、停止生成与 390px 溢出），CI `browser` 任务在 `test:documents` 后运行。

## 2026-12-21｜界面交互第二轮（键盘卡片、拖拽上传、无障碍名称）

- 知识库卡片底部改为可键盘聚焦的“阅读全文”按钮；案例库“查看详情”与课堂标题按钮补充显式点击与 `aria-label`，键盘 Enter 可直接打开对应弹窗。
- 合同审查上传区实现真正的拖拽文件：`dragover` / `dragleave` / `drop` 与拖拽高亮，读取逻辑抽为 `readContractFile()`，拖拽 TXT / MD / CSV 后与点击上传一样自动审查。
- 日历前后月按钮、月份节点详情箭头以及窄屏折叠导航补充 `aria-label` / `title`，窄屏下图标导航拥有可访问名称。
- `scripts/test-ui.mjs` 扩展至 14 项检查：新增三类卡片键盘打开、合同拖拽上传、日历与窄屏导航可访问名称。

## 2026-12-21｜视觉状态统一与 Element Plus 主题/中文语言包打磨

- 中文语言包：`App.vue` 用 `<el-config-provider :locale="zhCn">` 包裹路由视图，`main.ts` 引入 config-provider 样式；表格空态由 `No Data` 改为“暂无数据”，分页按钮 `aria-label` 由英文改为“上一页/下一页”。
- 品牌主题统一：在 `main.css` 的 `:root` 声明 Element Plus 主色、成功、警告、危险、信息色及其 light/dark 变量，对齐现有品牌色带；分页激活、开关、轻量按钮、加载态由默认蓝色改为品牌绿色。
- 视觉与状态细节：`.page-heading p` 限制行宽 880px 改善长段落阅读；表格空状态统一字号/颜色并设空块高度 140px；“Agent回复状态”列宽 115→130、咨询标题 min-width 265→250，消除表头折行；顶部操作按钮（`.page-heading__actions .el-button`）补齐悬停/按压反馈并对蓝色主操作统一深蓝 hover；卡片增加 `:focus-within` 与 hover 一致的边框/阴影；`.icon-action` 增加过渡与按压缩放；文字操作按钮（`.text-action`、`.card-read-btn`、`.read-case-btn`、`.view-detail-btn`）改为深绿 `--primary-deep` 提升对比度并扩大竖向点击区；`.el-message` 圆角与阴影统一；触摸设备禁用粘滞 hover 抬升。
- 加载与错误语义：Agent“正在检索与生成”气泡补 `role="status" aria-live="polite"`，警告条补 `role="alert"`；合同审查加载区补 `role="status" aria-live="polite"`。
- `scripts/test-ui.mjs` 扩至 15 项：新增 `themeAndLocale`（检查 `--el-color-primary` 与分页中文标签），并把搜索跳转与预填断言改为 `waitForURL` / `waitForFunction`，降低弱网或冷启动下的等待抖动。

## 2026-12-21｜性能、健壮性与重复逻辑收敛

- 检索性能：`src/utils/rag.ts` 按 `articles` 数组引用用 `WeakMap` 缓存切片与 BM25F 索引，`getKnowledgeStats` 复用缓存；`src/utils/caseRetrieval.ts` 缓存案例分词、词频 Map、文档频率与平均长度，`scoreCase` 直接读取预计算词频。同一 18 题 × 5 轮基准热态平均 `runRetrieval` 耗时 23.92 ms → 0.28 ms，`eval:rag` / `eval:rag:hard` 指标与排序不变。
- 重复逻辑收敛：新增 `src/utils/browserStorage.ts` 统一 7 个 store 的 localStorage 可写探测；`src/utils/download.ts` 提取 `downloadBlob`；`legal-api.mjs` 提取 `applyToolCalls`、`resolveGeneratedMode`、`buildModelFailureResult`，普通与流式问答共用；`useLegalAgent.ts` 提取 `sessionModeBadge` / `messageModeBadge` / `describeSessionMode` / `describeMessageMode`，`Agent.vue` 模板移除两段嵌套三元表达式。
- 健壮性与边界：`legal-api.mjs` 增加 `numberFromEnv` 避免非法温度/Token/限流环境变量变成 `NaN`；限流改为全部检查通过后才计数，每分钟超限的拒绝请求不再消耗单 IP 日额度；`readJsonBody` 增加 settle 保护并修复超大请求体因提前 `destroy` 无法返回 413（现返回 `{"error":"请求体过大"}` 与 HTTP 413）；`useLegalAgent.ts` 增加输入法组合态屏蔽回车、会话切换后丢弃过期请求、局部捕获 AbortController 与超时清理、后续对话历史排除已停止的未完成回答。
- 测试：`legal-api.test.mjs` 在现有测试内补充“分钟超限不消耗日额度”“非法 LLM_TEMPERATURE 回退默认值”；`local-stores.test.mjs` 补充 `getBrowserStorage` 无全局对象/可用/写入失败三分支；`test-ui.mjs` 扩至 16 项，新增 `imeGuard` 与停止后下一轮请求历史断言。
- 验证：`format:check` / `lint` / `typecheck`、`test` 72/72、`test:coverage`（99.07% line / 78.04% branch / 91.47% functions）、`test:ui` 16 项全过、`build`、`build:offline`（3.48 MB）、`test:offline` 通过；本机接口实测非法 JSON 返回 400、超 1MB JSON 返回 413。

## 2026-12-21｜纯 CSS 布局与视觉层次打磨

- 容器与对齐：`:root` 新增 `--content-max-width: 1560px`、`--content-gutter: 28px`、`--shadow-xs`；`.page-content` 最大宽度 1560px 并居中，`.topbar` 左右内边距用 `max(28px, calc((100% - 1560px) / 2 + 28px))` 与内容区对齐；`.app-shell` 增加极淡绿色径向背景。
- 间距与层级：`.page-heading` 下边距 20→22px，副标题/标题区补充 `text-wrap: balance` 与字距微调；`.panel-head` 内边距 18/20→20/22px、`.panel-body` 20→22px；`.toolbar` / `.pagination-bar` 水平内边距 16→18px 并补 `--shadow-xs`；`.stat-grid` 间距 13→14px、下边距 15→16px；`.section-grid`、`.card-grid` 间距统一 16px；`.stat-card__value`、表格单元格与指标数值启用 `tabular-nums`。
- 颜色与可读性：表格表头文字由 `#7b8881` 改为 `var(--muted)`，字母间距 0.3→0.2px。
- 响应式：≤980px 页面内边距统一 20px 18px 30px，面板头尾 18px，标题区下边距 18px；≤700px 页面内边距 18px 12px 28px，标题区下边距 16px，操作区取消 `margin-left:auto` 并与标题纵向排列；修复 `.page-heading__copy` 在纵向布局下的 flex 尺寸异常。
- 仅修改 `src/styles/main.css`，未改任何 Vue 模板、脚本、接口或结构。

## 2026-12-26｜按 taste-skill 收敛视觉语言与信息层级

- 单一主色：顶部操作按钮（`.page-heading__actions .el-button--primary`、`.refresh-button`、`.header-export-btn`、`.new-consult-btn`、`.new-review-btn`、`.new-doc-btn`）由蓝色改为品牌绿，悬停 `#0f8153`、按压 `#0c6e46`，与 Element Plus 主题主色一致；首页、Agent、合同审查、文书生成、三类记录页、日历、风险预警、个人中心的统计/指标图标色统一为品牌绿（`rgb(22,163,106)`），仅保留“本次命中风险 / 高风险预警”等语义红色。
- 去模板痕迹：移除 `PageHeader` 每页重复的“法佑青年 · 智慧普法平台”眉标（含 `pulse-dot` 动画）与首页 `YOUTH LEGAL GUARD` 大写眉标；移除知识库“法律知识中心”、案例库“以案释法”眉标徽章与文书页 `STEP 01`；知识卡片移除 `01/02/03` 大号装饰序号与顶部分类色条；案例卡片移除 `CASE 001` 编号；移除知识分类卡箭头与案例精选卡“查看处理结果”箭头；文书表单 `01/02` 小方块序号改为品牌色竖条 + 标题。
- 案例库统一：`case-card__banner` 的蓝/紫/橙/红四种高饱和渐变全部统一为品牌深绿渐变（`#1b6b4d → #269d6c`），分类徽标提高文字对比度（白色 92% + 深色半透明底）。
- 排版与交互：Agent 页副标题由一长段（移动端约 6 行）压缩为两句；`.page-heading p` 最大宽度 880→760px；`.stat-card__description` 启用 `text-wrap: pretty` 避免单字孤行；知识/案例/课堂卡片增加 `:active` 按压反馈（`translateY(-1px)`）。
- 测试：`scripts/test-ui.mjs` 扩至 17 项，新增 `kpiAccent`（首页 5 个统计图标均为 `rgb(22,163,106)`、刷新按钮背景为品牌绿）。
- 说明：`taste-skill` 已通过项目级 Junction（`.workbuddy/skills/taste-skill` → `D://Codex//taste-skill//skills//taste-skill`）接入，但本会话启动时 skill 目录未包含它，`Skill` 工具返回找不到；本次按直接读取 `SKILL.md` 与 `references/craft.md` / `interactions.md` 的规范执行，`gate.mjs` 钩子未运行。

## 2026-12-26｜按用户确认恢复案例分类色横幅

- `src/views/CaseLibrary.vue`：恢复 `.case-card__banner.blue / .purple / .orange / .red` 四种分类渐变（蓝 `#255a9d→#4385cf`、紫 `#51449b→#7969cf`、橙 `#9b6921→#d99e3c`、红 `#8e3633→#ce625b`），与“兼职劳务/校园纠纷/网络侵权/房屋租赁/反诈防骗”等分类对应，解决整页统一深绿横幅过于单一的问题；保留此前对分类徽标的对比度改进（白色 92% + 深色半透明底）与 `CASE 001` 编号移除。
- 其余 taste-skill 收敛改动（品牌绿主按钮、统计图标统一、去眉标与序号、Agent 副标题压缩等）保持不变。

## 2026-12-26｜公网演示同步与沙箱旧 .js 覆盖修复

- 发布：将当前源码（P0 输出过滤、P1 自然拆包、多轮界面与交互打磨、Element Plus 中文与品牌主题、检索缓存与健壮性修复、CSS 布局、taste-skill 视觉收敛、案例分类色横幅）同步到 `.runtime/deploy/fayou-online-demo/` 并覆盖发布同一分享链接；服务端 `.env.local` 保留未动、未入库。线上 `/api/health` 返回 `outputSafetyFilter: "rule-based-output-filter"`，`/.env.local` 仍为 403。
- 问题：云沙箱残留上一版本的 29 个 `src/**/*.js`，Vite 默认 `.js` 优先于 `.ts`，导致无扩展名导入命中旧代码，线上 Agent 报缺少 `messageModeBadge` 导出。
- 修复：`vite.config.js` 设置 `resolve.extensions` 为 `['.mjs', '.ts', '.mts', '.vue', '.js', '.jsx', '.tsx', '.json']`，`.ts` 优先于 `.js`。线上实测 Agent 页面加载 19 个 `.ts` 模块、`/src/` 下 0 个 `.js` 请求，页面无控制台错误；本地 lint/typecheck、test 72/72、test:ui 17 项、build、build:offline、test:offline 均通过。

## 2026-12-26｜功能补齐第 1 步：合同读取 DOCX + 文书导出 Word

- 新增 `src/utils/docx.ts`（依赖 `fflate@^0.8.4`）：`extractDocxText()` 本地解包读取 `.docx` 的 `word/document.xml`，保留段落、换行、制表符、表格单元格与 XML 实体，限制正文 8MB，不联网不上传；`buildDocx()` 生成 A4 版式 DOCX（黑体标题、宋体小四正文、1.5 倍行距、首行缩进 2 字符、免责声明）。
- `src/utils/download.ts` 新增 `downloadDocx()`；`DocumentGenerator.vue` 预览操作区/弹窗与 `DocumentRecords.vue` 记录行/预览弹窗增加“导出/下载 Word”，保留 HTML 导出；`ContractReview.vue` 上传与拖拽支持 `.docx` 并自动提取正文审查，PDF 与旧版 `.doc` 仍提示复制正文粘贴。
- 测试：新增 `scripts/docx.test.mjs`（6 项）与夹具 `scripts/fixtures/contract-sample.docx`；`test` 共 78 项；`test:ui` 扩至 18 项（新增 `contractDocx`）。

## 2026-12-26｜预构建 fflate，修复首次进入文书页触发整页刷新

- `vite.config.js` 增加 `optimizeDeps.include: ['fflate']`：新依赖只在文书路由动态加载时被发现，Vite 会临时重优化并整页刷新，导致 `d5214c7` 的 CI `browser` 第 8 步失败；预构建后本地冷启动 `test:documents`、`test:ui` 均通过。

## 2026-12-26｜咨询记录载入 Agent 上下文继续追问

- `useLegalAgent.ts`：`/agent?record=<id>` 从 `fayou.consultations.v1` 读取本机记录，恢复问题、回答、引用、提示、模式与耗时作为当前会话前 1 轮；找不到/缺正文/安全拦截记录提示且不改会话；载入后清理一次性参数；`startNewChat` 清空载入状态。
- `ConsultationRecords.vue`：记录行新增“追问”，详情底部/弹窗 footer 增加“载入继续追问”，示例记录改为“去 Agent 新提问”；校验示例/缺正文/安全拦截记录。`Agent.vue` 增加“已载入本机咨询记录 … 原记录不会被修改，新问答另存为新记录”提示。
- `test:ui` 扩至 19 项（新增 `resumeRecord`）。验证：lint/typecheck/format、test 78/78、test:ui 19 项、build、build:offline 3.50 MB、test:offline 通过；1440/390px 无横向溢出无报错。
