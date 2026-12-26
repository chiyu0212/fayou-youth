# 法佑青年 · 大学生普法 Agent

![CI](https://github.com/chiyu0212/fayou-youth/actions/workflows/ci.yml/badge.svg)

面向学科竞赛演示的大学生智慧普法后台系统。项目基于 Vue 3、Element Plus 与 ECharts 构建，典型法律案例库和普法小课堂依据公开材料整理。首页统计与最近动态来自当前浏览器保存的本机记录；文书生成、合同审查、法律咨询、普法测评、课堂学习进度、日历订阅与个人资料均支持本机持久化（仍会展示明确标注的示例记录）；法律风险预警页面与首页地图点位为固定演示数据并在页面标注。

公开代码仓库：<https://github.com/chiyu0212/fayou-youth>（GitHub，Public）

## 快速运行

实测环境：Windows、Node.js 22.14.0、npm 10.9.2。以下命令在项目根目录执行。无需登录、无需密钥即可使用本地检索。

**Windows（推荐）**：在 PowerShell 中运行。已有完整依赖时跳过第一行。

```powershell
.\run.cmd ci
.\run.cmd
```

按终端显示的地址打开首页，默认是 `http://127.0.0.1:5173/`，按 Ctrl+C 结束。直接双击 `run.cmd` 也可以启动开发服务。脚本优先使用 `.runtime/node/` 内的便携 Node 和 npm，在没有便携环境的新副本中使用已安装的 Node.js。项目不提交可执行环境或依赖文件。

- 便携环境：将 Windows Node.js 发行目录的内容放到 `.runtime/node/`，其中应有 `node.exe`、`npm.cmd` 和 `node_modules/npm/`。运行 `.\run.cmd run runtime:check` 可检查 Node、npm、临时目录和缓存是否都在项目内。该检查面向便携环境，系统安装的 Node 不符合此项路径限制。
- `run.cmd` 和三个 Windows 启动脚本只在当前进程中设定运行环境。临时文件、npm 缓存、日志、测试浏览器和临时用户目录集中在 `.runtime/` 下。请始终从此入口运行需要隔离的任务，不要直接调用全局 npm。个人浏览器及操作系统的自身数据由它们各自管理。
- 其他平台：已安装 Node.js 和 npm 时，依次执行 `npm ci`、`npm run dev`。下表中的 `.\run.cmd` 可换成 `npm`。

| 命令 | 作用 |
| --- | --- |
| `.\run.cmd run typecheck` | 运行 `vue-tsc --noEmit` 对整个前端层做 TypeScript 静态检查（`src/**/*.ts`、`src/**/*.vue` 与 `.d.ts`） |
| `.\run.cmd run lint` | 使用 ESLint 10 扁平配置检查 `src/`、`scripts/`、配置与测试脚本；`lint:fix` 自动修复；`.vue` 走 `eslint-plugin-vue`，与 Prettier 规则不冲突 |
| `.\run.cmd run format:check` / `format` | 用 Prettier 3 检查 / 写入 `src/**/*.{js,ts,vue,css}`、`scripts/**/*.mjs`、配置文件；忽略 `docs/`、构建物、依赖与运行时目录 |
| `.\run.cmd test` | 校验案例及课程数据、民法典 1260 条及来源元数据；测试问答与合同语义接口（30 项，含无密钥本地摘录/缺依据/追问、模拟模型成功/失败回退、案例关联、法条精确命中与 `[L1]` 引用、已配置时模型直答与追问、通用问题误命中修复、SSE 流式分片/回退/路由、Function Calling 本地工具调用/流式工具增量/工具不支持回退/轮次上限、合同语义分析解析/限额/失败、用量回传、限流计数持久化与状态文件不含明文 IP）、本地检索（7 项：口语同义词表扩展、虚词剔除、BM25F 字段加权、多场景命中、无依据拒答、短追问、多子句 RRF 融合）、安全过滤（12 项：正常法律问题放行、提示词注入、违法操作请求、自伤风险、安全拦截不调用模型、HTTP/SSE 返回结构、合同注入拒绝与提示词防护、输出正常普法不误拦、输出拦截提示词泄露/自伤方法/毒品配方/诈骗话术、空格与零宽字符绕过、问答与流式输出过滤替换并清空引用）、文书本机存储（5 项）、合同审查记录存储（6 项）、咨询记录存储（4 项）、其余本机存储（5 项）、Element Plus 图标按需注册校验（1 项，防止新增图标漏注册）、合同规则引擎（2 项：示例合同命中与定位、风险评分边界）与 DOCX 读写（6 项：生成结构/转义控制字符/段落表格实体提取/无效与超大文件拒绝/ArrayBuffer 兼容），共 78 项。不会调用外部模型 |
| `.\run.cmd run test:coverage` | 在 `test` 基础上启用 Node 内置覆盖率（`--experimental-test-coverage`），统计 `src/**/*.ts`、`scripts/legal-api.mjs`、`scripts/agent-tools.mjs`（排除测试文件）：阈值 line ≥95%、branch ≥70%、functions ≥85%；2026-12-26 实测 78/78 通过，line 99.08% / branch 78.86% / functions 91.78%。仅 Node 单元/接口测试覆盖率，不含前端页面交互覆盖率 |
| `.\run.cmd run eval:safety` | 运行 `scripts/safety-eval-set.json` 61 例本地确定性对抗评测（输入 36：24 拦截 + 12 放行；输出 25：13 拦截 + 12 放行）；输出 `docs/eval/safety-eval-result.json`，摘要见 `docs/eval/safety-eval-summary-2026-12-20.md`。不调用模型；自建开发集，不是独立盲测 |
| `.\run.cmd run perf:report` | 读取 `dist` 统计 JS/CSS 原始与 gzip 体积，并启动 `vite preview` 用项目内 Chromium 对首页、Agent 页做 3 次冷加载中位数采集；默认写入 `docs/eval/perf-report.json`（`--out` 可指定路径）。需先 `run build`；仅本机基线，不等同 Lighthouse 或真实网络数据 |
| `.\run.cmd run eval:rag` | 在原有 18 题开发回归集上对比检索基线与优化方案，输出命中率、案例命中、引用结构一致性、拒答、追问与耗时 |
| `.\run.cmd run eval:rag:hard` | 在自建难题开发集（36 口语 + 3 多意图 + 5 无依据 + 3 短追问）与留出集（24 + 2 + 5 + 2）上输出 BM25F-only 与增强检索的消融对比（Hit@1/3/5、MRR、nDCG@5、拒答、追问、延迟），写入 `docs/eval/rag-eval-hard-result.json`；摘要见 `docs/eval/rag-eval-hard-summary-2026-12-20.md`。不是独立盲测，也不评估大模型生成答案 |
| `.\run.cmd run eval:qa` | 真实调用已配置模型，在 24 题开发评测集上对比「本地检索摘录 / 模型直答基线 / RAG」：检索命中、引用可追溯率、法条原文逐字率、无依据问题保守提示率、耗时与 Token 用量；默认写入 `docs/eval/qa-eval-result.json`（可用 `QA_EVAL_OUT` 指定文件名）；最新重跑（2026-12-20，含 RAG 深化与 Function Calling）见 `docs/eval/qa-eval-result-2026-12-20.json` 与 `docs/eval/qa-eval-summary-2026-12-20.md`：24/24 成功，检索/案例/引用/拒答 100%，Token 87,725（工具调用占约 59%，较旧评测 +192%）。会消耗模型额度，且不是独立盲测或人工准确性评审 |
| `.\run.cmd run test:documents` | 需先启动 5174 开发服务（见上）。用项目内 Chromium 验证文书保存、刷新保留、继续编辑、版本递增、删除、浏览器上下文隔离、手机宽度不横向溢出及问答案例跳转 |
| `.\run.cmd run test:ui` | 需先启动 5174 开发服务。用项目内 Chromium 验证界面交互细节：Ctrl/⌘+K 全局搜索与 Agent 预填、通知按钮如实提示、侧栏真实服务状态与 Agent 入口、静态页隐藏无效刷新、未知路由回首页、停止生成（未完成回答不写入咨询记录、不进入下一轮历史）、移除未接入占位按钮、输入法组合态回车不发送、首页统计图标与主操作按钮统一品牌绿、Word（.docx）合同上传提取并自动审查、从咨询记录载入上下文继续追问，以及 390px 下无横向溢出（共 19 项）|
| `.\run.cmd run build` | 输出生产用前端到 `dist/`，不包含 Node API |
| `.\run.cmd run preview` | 本地预览生产静态页面，不启动模型接口 |
| `.\run.cmd run build:offline` | 生成根目录下的 `法佑青年-离线版.html` 和配套 PWA 文件 |
| `.\run.cmd run serve:offline` | 构建离线版后，在可信局域网中启动页面和 API，默认端口 8080 |
| `.\run.cmd run browser:install` | 可选，下载自动测试和离线启动脚本使用的 Chromium 到项目目录（需要网络） |
| `.\run.cmd run test:offline` | 安装测试浏览器、构建离线版后检查页面并输出截图；包含离线问答案例来源、民法典第20条精确命中、咨询记录本机保存、合同审查保存、文书保存与首页本机统计冒烟 |

## 代码规范、TypeScript 与持续集成（CI）

- **代码规范**：`eslint.config.js`（ESLint 10 + `@eslint/js` + `typescript-eslint` + `eslint-plugin-vue` 推荐规则 + `eslint-config-prettier`）、`.prettierrc.json`（无分号、单引号、120 列、LF）与 `.prettierignore`。常用命令：`.\run.cmd run lint`、`.\run.cmd run lint:fix`、`.\run.cmd run format`、`.\run.cmd run format:check`。当前 lint（0 error / 0 warning）与格式检查均通过。
- **TypeScript（严格模式已开启，前端与共享层全部 TS）**：`tsconfig.json`（`noEmit`、`moduleResolution: Bundler`、`strict: true`、`noFallthroughCasesInSwitch: true`、`allowImportingTsExtensions: true`、`allowJs: true`、`skipLibCheck: true`）+ `src/env.d.ts`。前端层的入口 `src/main.ts`、路由 `src/router/index.ts`、回答状态机 `src/composables/useLegalAgent.ts`、`useSpeech.ts`、`markdown.ts` 与 `download.ts` / `echarts.ts` / `useCasebook.ts` 为 `.ts`，全部 19 个带脚本的 `.vue` 组件为 `<script setup lang="ts">`；2026-12-20 进一步将全部共享层 `src/data/*.ts`（`civilCode`、`casebook`、`caseSources`、`mock`）与 `src/utils/*.ts`（`rag`、`ragLexicon`、`legalPipeline`、`statuteRetrieval`、`caseRetrieval`、`contractRules`、各 `*Store`、`safety`、`elementIcons` 等）迁移为 TypeScript，补充 `CivilCodeArticle`、`LegalCase`、`CaseSource`、`KnowledgeArticle`、`KnowledgeRetrievalResult`、`ContractRecord`、`ConsultationRecord`、`QuizAttempt` 等接口与输入容错类型。`vue-tsc --noEmit` 在 `strict: true` 下 0 error。Node 脚本与测试通过 `node --experimental-strip-types` 直接运行 `.ts`（实测 Node.js 22.14.0，CI 固定同版本；只使用可擦除的类型语法，不依赖 enum/namespace），导入路径显式带 `.ts` 后缀。保留 `allowJs: true` 仅为兼容未来脚本，`src/` 下已无 `.js` 模块。
- **持续集成（GitHub Actions）**：`.github/workflows/ci.yml` 在 push / PR 到 `main` 及手动触发时运行，固定 Node.js 22.14.0、`npm ci` 锁定依赖，配置并发取消旧任务与只读权限，包含两个任务：
  - `quality`：`lint` → `format:check` → `typecheck` → `test:coverage`（78 项单测 + 数据校验 + 覆盖率阈值 line ≥95 / branch ≥70 / functions ≥85）→ `eval:safety`（61 例安全规则对抗评测）→ `build` → `build:offline`。
  - `browser`：把 Playwright Chromium 下载到 `.runtime/browsers`（`playwright-core install --with-deps chromium`），运行 `build:offline` → `test:offline`；再启动 5174 开发服务并轮询 `/api/health`，运行 `test:documents`（文书保存/编辑/版本/删除、浏览器上下文隔离、390px 溢出、问答案例跳转）与 `test:ui`（界面交互细节回归），结束后清理服务进程。
  - CI 不调用真实大模型（不配置密钥、不消耗额度），已运行确定性的 `eval:safety`；未运行 `eval:rag` / `eval:qa` / `eval:rag:hard` / `perf:report`；浏览器任务覆盖离线单文件、文书与本机记录及界面交互回归（`test:ui`），仍不是全部 14 路由的浏览器回归（本机另行验证过全部 14 路由）。README 顶部已加 CI 徽章。
- **Element Plus 按需引入（2026-12-20）**：`vite.config.js` 与 `vite.config.offline.js` 注册 `unplugin-vue-components` + `ElementPlusResolver({ importStyle: false })`（新版解析器返回组件/指令两个解析器，需用 `[...ElementPlusResolver(...)]` 展开）；模板 `<el-*>` 自动按需引入，组件 CSS 在 `src/main.ts` 于 `main.css` 之前统一引入 22 条样式入口（含 `message` / `message-box` / `base`），保持自定义 `.el-*` 覆盖顺序；移除全量 `app.use(ElementPlus)` 与 `element-plus/dist/index.css`。图标改为 `src/utils/elementIcons.ts` 仅显式注册源码实际引用的 94 个（不再是 293 个全量），`scripts/element-icons.test.mjs` 扫描源码校验漏注册。
- **构建分包（Vite/Rollup `manualChunks`，P1 自然拆包）**：只固定 `vendor-vue`、`vendor-echarts`、`vendor-qrcode` 分块，移除 `vendor-element-plus` 与兜底 `vendor`，让 Rollup 按路由动态导入与图标依赖自然拆包；`echarts` 按需注册（`src/utils/echarts.ts`：Line/Pie/Bar/EffectScatter + Geo/Grid/Legend/Title/Tooltip + Canvas 渲染器）。入口不再静态加载 825 KiB 全量 Element Plus 块。
- **实测变化（Element Plus 按需 + P1 按路由自然拆包，2026-12-20）**：全量→按需阶段 CSS 574.8→371.1 KiB（-35.4%），离线单文件 3.78→3.47 MB。P1 自然拆包后：JS 原始总量 3,185.0→2,740.4 KiB（-14.0%；gzip 1,027.0→892.7 KiB，-13.1%），41 个分块；本地 `vite preview` Chromium 3 次中位数首屏 JS encoded：首页 813.4→528.5 KB（-35.0%）、Agent 561.6→319.2 KB（-43.2%）；DCL 首页 75→57 ms、Agent 74→51 ms；FCP 首页 364→416 ms、Agent 240→260 ms，方向不一致属波动，不宣称首屏耗时稳定变快。详表见 `docs/eval/perf-p1-2026-12-20.md`，原始 JSON 见 `docs/eval/perf-report-p1-{before,after}-2026-12-20.json`；此前按需阶段见 `docs/eval/perf-baseline-2026-12-20.md`。
- **性能与可维护性优化（2026-12-21）**：`rag.ts` / `caseRetrieval.ts` 按数据数组引用用 `WeakMap` 缓存知识切片、BM25F 索引与案例词频，避免每次问答重复分词；同一 benchmark（18 题 × 5 轮）热态 `runRetrieval` 平均 23.92 ms → 0.28 ms（冷启动首问仍会构建索引），`eval:rag` / `eval:rag:hard` 命中指标不变。提取 `src/utils/browserStorage.ts` 供 7 个本机 store 共用可写探测、`download.ts` 的 `downloadBlob`、`legal-api.mjs` 的工具结果写回 / 生成模式 / 回退结果 helper 与 Agent 生成方式文案 helper；修复每分钟超限的拒绝请求仍消耗单 IP 日额度、非法环境变量产生 `NaN`、超大请求体无法返回 413、中文输入法组合态回车误发送、会话切换后旧请求覆盖新会话状态、停止后的未完成回答进入下一轮上下文等边界问题。
- **边界**：自然拆包后共有 41 个 JS 小块，HTTP/2 下请求数增多；`Dashboard`（约 583 KiB，含地图 GeoJSON）与 `Agent`（约 671 KiB，含民法典数据与聊天逻辑）仍是较大路由块，首屏仍会加载 `vendor-echarts`（约 557 KiB 原始）与当前路由所需 Element Plus 组件；`chunkSizeWarningLimit` 保持 1000。未做真实网络限速与 Lighthouse 评分，仅提供可重复的本机基线脚本。TypeScript 已开启 `strict: true` 并覆盖前端 `.ts/.vue` 与共享层 `src/data/*.ts`、`src/utils/*.ts`；Node 脚本通过 `--experimental-strip-types` 运行（Node 22.14+，CI 固定 22.14.0）。新增动态/字符串图标需同步加入 `src/utils/elementIcons.ts`（由 `element-icons.test.mjs` 扫描兜底）。

## 系统架构与 AI 配置

Vue 3 和 Vue Router 负责页面、交互和导航，Element Plus、ECharts 分别提供界面组件和图表。Vite 开发服务挂载 Node API。局域网服务复用相同的接口处理器；直接打开单文件 HTML 时只在浏览器内检索。

```text
问题 → 浏览器对话组件 → POST /api/agent/stream（SSE；/api/agent 普通 JSON 保留兼容）→ 民法典条文号精确匹配（1260 条，命中直接返回官方原文）
                                      → 知识文章 BM25F + 领域词表扩展（18 篇 / 36 切片，Top-K 5；多子句时分句检索 + RRF 融合）
                                      → 公开案例摘要 BM25 + 领域词表扩展（36 个案例，Top-K 3）
                                      → 本地规则判断依据是否充足（法条/知识/案例任一命中即为有来源）
                                         ├─ 模型可用时可按需自主调用本地工具（Function Calling，最多 2 轮、最多 6 次）：
                                         │    get_civil_code_article（条号原文）/ search_civil_code（关键词找条文）
                                         │    / search_knowledge_base（知识文章）/ search_case_examples（公开案例）
                                         │    工具结果回传模型继续生成，命中的本地来源合并回结果（llm-tool）
                                         ├─ 已配置且本地无来源 → 模型直答，提示未经本地核验、无引用（llm-direct）
                                         ├─ 已配置且有来源 → 回答、法条 [L#] 与知识/案例引用、耗时（llm-rag）；问题过短时提示词要求先追问
                                         ├─ 未配置且有来源 → 本地检索摘录（local-extractive）
                                         ├─ 未配置且缺依据/过短 → 本地规则提示（local-guidance）
                                         └─ 模型调用失败 → 回退本地摘录或规则提示，并显示失败原因（流式先发 meta，再逐段发 delta，最后发 done 携带完整结果）
```

知识检索使用字段加权 BM25F（标题 3 / 标签 2.5 / 分类 2 / 法律名 1.5 / 正文 1）+ 领域词表查询扩展（`src/utils/ragLexicon.ts`：20 组、246 个口语触发词 → 206 个规范表达，仅做词面同义扩展，不调用模型）+ 多子句拆分与 RRF 融合（按标点和“还有 / 另外 / 同时 / 并且 / 而且 / 以及”分句，k=60）。分词前会去除“有什么 / 是什么 / 怎么办”等疑问套话并剔除“把我 / 我的”等纯虚词片段，触发词只使用具体短语，避免“房屋 / 实习”这类宽泛词把无依据问题误召回；检索默认启用查询扩展和低分过滤（知识默认 12 分、案例默认 8 分，门槛按各查询变体最高 BM25F 判定），并随结果返回真实得分、来源、日期、原文定位与链接。多子句时 `score` 为各变体最高 BM25F 分，排名由 RRF 融合决定，因此分数与名次不一定严格单调（界面已注明）。分层评测（自建难题开发集 + 留出集，非独立盲测）见 `docs/eval/rag-eval-hard-summary-2026-12-20.md`：留出集口语题 Hit@1 由旧实现 0.292 提升至 0.875，无依据拒答 5/5；未引入向量召回 / 重排。无本地来源时 `llm-direct` 提示词要求对一般法律概念先给出通俗、实质性回答并声明未经本地检索核验，不能只追问或拒答。问及“民法典第X条”时，由本地法条库精确匹配并返回官方条文原文、章节、发布机构、施行日期和官方链接；提示词以 `[L1]` 标注原文并要求逐字引用，`citations` 同步返回法条出处。输入命中安全规则时直接在服务端或离线前端拦截，不进入检索与模型链路，模式为 `safety-blocked`（见下文“输入安全与限流持久化”）。配置模型后，有本地来源为 `llm-rag`；模型调用了本地工具时为 `llm-tool`（工具来源合并回来源列表，引用只保留回答实际提到的法条/文章/案例）；无本地来源且未调用工具时改由模型直答并标注“未经本地来源核验”，模式为 `llm-direct` 且不返回引用；未配置模型时为 `local-extractive` 或 `local-guidance`。若供应商不支持 `tools` 参数（HTTP 400），自动去掉工具重试一次，不打断原有问答。流式接口与普通接口使用同一套检索、提示词、引用与回退规则：SSE 依次发送 `meta`（检索来源与预计模式）、`tool`（模型调用本地工具的执行记录）、`delta`（模型实际返回的增量文本）、`done`（完整结果）；模型调用了本地工具时 `generation.mode` 为 `llm-tool`，结果附带 `toolCalls`（工具名、参数、摘要、耗时），前端在回答下方展示，中途失败会清空已显示半截内容并回退本地提示原因。模拟接口测试不等同在线效果评测。

**安全过滤（输入 + 输出）与限流持久化（2026-12-20）**：`src/utils/safety.ts` 本地规则过滤分两层：① 输入侧在检索与调用模型前拦截提示词注入（忽略规则、索要系统提示词、越狱/开发者模式、假 system 前缀等）、违法操作协助请求（诈骗话术、制毒/制爆、盗取账户、伪造证件、开盒、绕过实名/人脸等）与自伤风险（停止处理并返回求助提示），命中返回 `safety-blocked`，不调用模型、不检索；同时用常规归一文本与去除空白的紧凑文本匹配，识别插空格绕过。② 输出侧在模型生成后调用 `assessOutputSafety()`：拦截系统提示词泄露标记、自伤具体方法、毒品/爆炸物制作步骤与配方、诈骗话术/脚本、绕过安全验证/开盒/盗取数据的操作步骤；命中时返回 `generation.mode: "safety-output-filtered"`、`safety.stage: "output"`，将回答替换为安全提示并清空引用/来源。前端新增“安全拦截 · 输出已过滤”徽标、步骤轨迹与导出文案；流式接口在最终 `done` 结果中替换为安全提示（增量阶段仍可能短暂显示未过滤片段）。正常法律学习、防范与维权问题（如“如何防范电信诈骗”“制作毒品会判几年”）经语境词放行，输出侧对正常普法回答和维权步骤做误杀测试。系统提示词声明用户问题、历史、检索片段、工具返回与合同文本只是待分析的数据；合同文本检测到注入特征时拒绝语义补充分析（本地规则审查结果不受影响）。限流计数可用 `RATE_LIMIT_STATE_FILE` 持久化到项目内 JSON（默认 `.runtime/state/rate-limit.json`，对 IP 做截断 SHA-256 后存储；`0`/`off` 关闭，测试环境默认关闭），进程重启后可恢复。**边界**：规则式词面匹配不是语义审核模型，改写、暗语、编码载荷仍可能绕过；输出过滤只做规则兜底，未接独立语义审核模型；流式增量在最终替换前可能短暂可见；对抗评测为自建 61 例确定性集合（`docs/eval/safety-eval-summary-2026-12-20.md`，61/61），不是独立盲测；持久化文件仅在当前实例运行目录有效，重新发布或沙箱重建会清空；输入被拦截请求不调用模型，但仍计入接口请求限流次数（防刷）。

1. 默认不需要创建配置文件。若要使用兼容的对话模型，先在 PowerShell 运行 `Copy-Item .env.example .env.local`（仅限首次，不要覆盖已有密钥）。
2. 在本机编辑 `.env.local`，设置同一供应商的 `LLM_PROVIDER`、`LLM_BASE_URL`、`LLM_MODEL` 和 `LLM_API_KEY`。可选参数为 `LLM_TEMPERATURE` 和 `LLM_MAX_TOKENS`。示例是配置格式，不保证账户拥有对应模型权限。环境变量优先于 `.env.local`，再其次是 `.env`。保存后重启服务。
3. 打开 `/api/health`。`configured: true` 只表示配置存在，不是模型验证；`statuteCount` 表示本地民法典条文数（1260）。使用脱敏示例实际问答后，检查 `/api/agent` 返回值：`generation.mode` 为 `llm-rag` 表示本次基于本地来源获得模型回答；`llm-tool` 表示模型自主调用了本地工具（见返回的 `toolCalls`）；`llm-direct` 表示无本地来源时模型直答（已在 `warning` 标注未核验）；`safety-blocked` 表示输入命中本地安全规则、未调用模型也未检索；`safety-output-filtered` 表示模型已生成但输出命中安全规则，回答已替换为安全提示并清空引用；`local-extractive` 表示仅本地检索摘录/法条原文。失败时查看 `warning`。本地模拟测试不证明在线模型效果；`configured: true` 也不代表换机后仍有效，密钥只在本机 `.env.local`。
4. 启用外部模型后，问题、部分历史和检索片段会发送给模型服务商，可能产生费用。不要输入真实案卷、身份证件或联系方式。密钥只放服务端，不要放到前端或提交到仓库。

**部署边界**：静态托管只提供前端。在线大模型演示还需在服务端提供同源的 `/api/health` 和 `/api/agent`，并先设置访问控制、限流和用量上限。局域网脚本和临时公网脚本都包含 API，不应直接把带付费密钥的服务对外开放。

## 演示方式

- 离线：先生成离线版，再打开单文件 HTML；源码仓库不包含生成物。修改代码后需重新构建。离线启动脚本只会自动打开项目内安装的 Chromium，不会切换到系统浏览器。
- 同一 Wi-Fi：完成安装后双击 `启动手机局域网版.bat`，按窗口提示访问，关闭终端后服务停止。
- 临时分享：`启动手机公网版.bat` 需要 SSH 客户端和网络，会主动建立第三方公网隧道并生成二维码。仅限明确需要公开演示时手动启动，地址会变化，不能作为长期部署。不要将访问地址、二维码或用户资料提交到仓库。

## 功能模块

- 首页仪表盘：服务指标、30 天咨询趋势、咨询类型分布、全国高校求助点位地图与实时动态。
- 普法知识库：8 类法律知识、搜索筛选、收藏、分页与条文详情弹窗。
- 普法小课堂：36 节案例课堂，支持“学习清单”收藏与“已学”进度（按案例 id 保存在本机）。
- 普法测评：8 题限时答卷、真实得分/错题解析/能力画像（按本次作答统计）、本机测评档案（成绩、用时、错题选项）与成绩单 TXT 导出；无虚构排行榜或积分。
- 法律日历：年度法治节点日历（使用真实当前日期），可订阅/取消节点提醒并保存在本机，列出“我订阅的提醒”；仅保存偏好，不发送推送。
- 个人中心：资料与通知偏好写入本机、头像本地预览、真实本机统计与最近足迹；明确标注未接入账号登录与身份验证。
- 法律风险预警：固定示例预警与资讯，页面标注“示例数据”，订阅开关仅保存本地偏好，不发送推送。
- AI 普法 Agent：多轮对话（SSE 流式逐字显示，模型失败自动回退本地并提示原因）、快捷提问、Agent 任务拆解、民法典条文号精确匹配（官方原文）+ 知识库 + 公开案例摘要三路召回、**本地工具调用（Function Calling）**——模型可自主调用《民法典》条号查询/关键词检索、知识文章检索、公开案例检索四类工具补充资料，回答下方展示工具调用记录、来源引用（法条章节/施行日期/官方链接，案例发布机构/日期/原文定位/链接）、依据不足先追问与结论导出；每轮问答自动保存到本机咨询记录；在咨询记录页可点击“追问”或“载入继续追问”，把该记录的 1 轮问答载入 Agent 作为上下文继续多轮追问（顶部显示载入提示；不修改原记录，新问答另存为新记录；示例记录与安全拦截记录不可载入）。
- 界面与交互细节（2026-12-21）：Ctrl/⌘+K 聚焦全局搜索（Esc 清空）；Agent 生成中可点击“停止生成”或按 Esc 中止，未完成回答标记“已停止生成 · 未完成”、不写入咨询记录；移除未接入存储的反馈/附件/更多设置占位按钮；侧栏状态改为读取 `/api/health` 的真实结果，Agent 入口可点击跳转；静态页面隐藏无实际动作的刷新按钮，刷新提示改为“当前页面数据已刷新”；通知按钮如实说明未接入；未知路由回到首页；补充跳转主内容链接、键盘焦点轮廓与减少动效偏好支持。第二轮补齐：知识库卡片增加可键盘聚焦的“阅读全文”按钮，案例库与课堂卡片支持键盘 Enter 打开；合同上传区实现真正的拖拽 TXT / MD / CSV 并自动审查；日历前后月与节点详情按钮、窄屏图标导航补充可访问名称。第三轮统一 Element Plus 中文语言包与品牌主题：通过 `el-config-provider` 加载 `zh-cn`，表格空态、分页、日期选择等不再出现英文；`--el-color-primary/success/warning/danger/info` 变量对齐品牌色板，分页激活、开关、轻量按钮、加载态不再使用默认蓝色；表格空状态统一为“暂无数据”并调整空块高度；“Agent回复状态”列不再折行；顶部操作按钮补齐悬停/按压反馈，卡片增加 `:focus-within` 高亮，文字操作按钮对比度提升，触摸设备禁用粘滞 hover 抬升。布局样式：内容容器最大宽度统一为 1560px、桌面边距 28px，顶部栏左右边距随容器自动对齐（1280/1440/1920/2560px 实测对齐误差均为 0）；页面标题区、面板、工具栏、分页条间距与阴影层级统一，统计卡与卡片网格间距统一为 14–16px；表头文字对比度提升并对表格数字与统计数值启用等宽数字（tabular-nums）；≤980px 内边距 18px，≤700px 内边距 12px 且标题区与操作区转为纵向排列。taste-skill 一致性轮（2026-12-26）：全站顶部操作按钮与首页刷新由蓝色改为品牌绿（悬停深绿 `#0f8153`、按压 `#0c6e46`）；统计卡与各页指标图标色由多色（蓝/橙/紫/青/红）统一为品牌绿，只保留合同风险等语义红色；移除每页重复的“法佑青年 · 智慧普法平台”眉标、首页 `YOUTH LEGAL GUARD` 大写眉标、知识库/案例库/文书页的眉标徽章与 `STEP 01`、知识卡片 `01/02/03` 大号序号与顶部分类色条、案例卡片 `CASE 001` 编号、知识分类箭头与“查看处理结果”箭头；案例卡片保留按分类区分的蓝/紫/橙/红横幅（后续按用户确认恢复，分类徽标提高对比度）；Agent 页副标题压缩为两句；页面副标题行宽收窄至 760px，统计卡描述启用 `text-wrap: pretty`；卡片增加按压缩放反馈。
- Markdown 渲染与语音多模态：回答经 `markdown-it`（禁用内嵌 HTML）解析 + `DOMPurify` 白名单清洗后渲染标题/列表/表格/代码块，链接新窗口打开并加 `noopener noreferrer`；支持浏览器 Web Speech API 中文语音输入（Chrome/Edge，麦克风按钮）与回答朗读（语音合成）；首次语音输入提示音频由浏览器语音服务处理、请勿口述敏感信息，不支持或识别失败时明确提示并保留文字输入。
- 首页数据仪表盘：5 张统计卡（本机咨询/文书/合同/测评次数与真实知识库条目数）、近 30 天本机咨询趋势、咨询分类占比与最近动态均由本机记录实时计算；校园点位地图为固定演示数据并标注。
- 法律文书生成：5 类模板、结构化信息填写、本地模板拼接、正文编辑、保存 / 更新到本机记录、可打印 HTML 与 Word（.docx）导出（生成页、预览弹窗与文书记录页均可导出 Word；不支持 PDF 导出）。
- 合同 / 协议智能审查：文本粘贴与 TXT / MD / CSV / DOCX 上传、本地规则识别风险、高亮定位、修改建议、法律依据、审查记录本机保存（含命中明细）及报告导出；DOCX 由 `fflate` 本地解包读取 `word/document.xml`（保留段落、换行、制表符与表格单元格文本，不读取页眉页脚/批注/修订删除文本，8MB 正文上限，不联网、不上传）；可选「大模型语义补充分析」——仅在用户点击并确认后把合同文本（≤8000 字）发送给已配置模型，模型提示的风险单独标注、单独保存、不计入规则风险与评分，需人工核对；PDF 与旧版二进制 `.doc` 仍不支持直接解析，需复制正文粘贴；不保存合同原文。
- 典型法律案例库收录公开案例，提供分类检索、收藏、处理结果和原文链接。
- 大学生法律风险预警：分级预警、30 天风险趋势、法律资讯、风险占比及高校对比。
- 普法小课堂每课对应一案，包含判断题、处理结果、行动建议和课后练习。
- 法律日历：月历切换、法治节点悬浮详情、法律时效与待办提醒。
- 咨询 / 文书 / 合同记录：统计卡片、筛选、分页、详情与导出操作。其中文书生成记录、合同审查记录、咨询记录均读取当前浏览器 `localStorage` 的本机记录（支持查看、导出 / 下载、删除；文书还可继续编辑；示例记录明确标注且不可编辑、下载、导出或删除）；各记录页统计与分布只汇总本机记录，示例记录单独计数；咨询记录详情可回看当轮问题、回答、回答方式、检索来源、提示与实际耗时，并可“载入继续追问”：跳转 `/agent?record=编号`，由前端读取本机记录恢复问题与回答（含引用与提示）作为对话历史，页面清理一次性 `record` 参数并显示已载入提示；继续提问时该轮问答进入后续 `history`，原记录不变、新问答另存为新记录。
- 普法测评：单选、多选、判断题，计时答题、自动评分、错题解析与能力画像。
- 个人中心：头像模拟上传、姓名历史下拉补全、资料编辑、账号安全与三项学习统计。

## 民法典法条库来源

- `src/data/civilCode.ts` 收录《中华人民共和国民法典》1260 条原文（含编/分编/章/节路径），数据来自最高人民法院官网《中华人民共和国民法典》全文页面（页面来源：新华网，2020-06-01 发布）：`https://www.court.gov.cn/zixun/xiangqing/233181.html`。页面载明 2020-05-28 通过；第一千二百六十条规定自 2021-01-01 起施行。
- 2026-12-19 用中国人大网《“典”亮我们的生活丨满八周岁的“小大人”有权做这些事吗》（2020-11-04）对第二十条文本做了交叉核验；其余条文未逐条与全国人大公报 PDF 对校，使用前仍应以官方发布文本为准。
- `src/utils/statuteRetrieval.ts` 只处理明确包含“民法典 + 第X条”（中文或阿拉伯数字）的查询，命中返回官方原文与出处，不做语义改写；法条更新或修正时需重新核对并更新本库，`.\run.cmd test` 中的数据校验会检查 1260 条连续性、关键条文字段和来源元数据。

## 在线演示（可选加分项）

- 公网地址：`https://fayou-youth-legal.app.workbuddy.host/?sharecode=QU5YGSR7XG`（需带 `sharecode` 参数打开；托管由 WorkBuddy 在线发布提供，应用可在「设置—数据管理—应用」管理）。2026-12-20 已多次同步：ESLint/Prettier、ECharts 按需与分包、Markdown/语音、TypeScript strict、RAG 深化（BM25F + 领域词表 + 子句 RRF）均已发布；`/api/health` 的 `retrievalMode` 已显示 BM25F 检索模式，页面 200、`/.env.local` 403。2026-12-20 18:20 已再次覆盖发布同一链接，同步最新源码：包含 AI 安全输入过滤、限流计数持久化、Element Plus 按需引入（按需引入阶段）、共享层 TypeScript 迁移与 CI 相关配置；`/api/health` 返回 `safetyFilter: "rule-based-input-filter"` 与 `rateLimitPersistence: true`。2026-12-26 已再次覆盖发布同一链接（沙箱与分享链接不变）：同步最新源码，包括 P0 输出侧安全过滤（`safety-output-filtered`）、P1 首屏自然拆包、多轮界面与交互打磨、Element Plus 中文语言包与品牌主题、检索索引缓存与健壮性修复、CSS 布局收敛、taste-skill 视觉一致性调整与案例分类色横幅恢复；`/api/health` 返回 `safetyFilter: "rule-based-input-filter"`、`outputSafetyFilter: "rule-based-output-filter"` 与 `rateLimitPersistence: true`。同时修复云沙箱保留旧版 `.js`、无扩展名导入命中旧代码的问题：`vite.config.js` 的 `resolve.extensions` 将 `.ts` 置于 `.js` 之前；实测线上 Agent 页面正常加载，`/src/` 下请求均为 `.ts` 模块（0 个 `.js`）。发布目录为 `.runtime/deploy/fayou-online-demo/`（仅 `src/`、`public/`、`index.html`、`package*.json`、`vite.config.js`、`scripts/legal-api.mjs`、`scripts/agent-tools.mjs`，服务端 `.env.local` 保留、未入库、未打印）。
- 该托管实例以源码运行 Vite 服务并挂载同一套 `/api/*` 接口，**服务端配置了 DeepSeek 密钥（仅存在于托管实例的 `.env.local`，不入库、不下发前端、已实测 `/.env.local` 返回 403）**：`/api/health` 返回 `configured: true`，Agent 支持真实 `llm-rag` / `llm-tool`（流式展示本地工具调用记录）/ `llm-direct` 流式回答，合同审查支持“语义补充分析”。
- 为防止密钥被滥用，托管实例的服务端限流已收紧（环境变量控制，默认值见 `scripts/legal-api.mjs`）：每 IP 每分钟 4 次、每 IP 每日 12 次、全局每日 120 次、实例总额度 240 次；超限统一返回 HTTP 429，前端会自动回退到本地检索/法条匹配并显示原因，不会编造回答。需要调整额度时修改部署实例的 `.env.local` 后重新发布。
- 访问者的咨询、合同、文书等记录仍只保存在各自浏览器 `localStorage`，不会上传服务器；示例记录为所有人共享的静态演示数据；无需登录和测试账号。
- 评审期可用性取决于托管服务；若托管暂不可用或额度用尽，可退回本机服务（需自行配置密钥）或离线单文件（`法佑青年-离线版.html`，纯本地检索）。

## 本机存储与隐私边界

- 文书生成页保存时写入当前浏览器 `localStorage` 的 `fayou.documents.v1`，包含表单快照和正文，用于刷新后保留、记录页查看与继续编辑；不上传服务器，不跨浏览器、不跨设备、不跨浏览器配置文件同步。清除站点数据会丢失；存储不可用时退化为当前页面内存并明确提示“仅本会话”。
- 其他本机键：知识库收藏 `fayou.knowledgeFavorites.v1`（仅本机已收藏文章 id，不再预置虚假收藏）、学习进度 `fayou.lessonProgress.v1`（已学课堂案例 id）、测评档案 `fayou.quizAttempts.v1`（最多 50 次，含成绩/用时/错题选项）、日历订阅 `fayou.calendarReminders.v1`（节点键，最多 80 项，仅保存偏好不推送）、个人资料 `fayou.profile.v1`（演示资料/头像 dataURL ≤700KB/通知偏好，头像仅接受 PNG/JPEG/WebP dataURL），均只保存在当前浏览器、未加密。
- Agent 每轮完成回答后由前端写入 `fayou.consultations.v1`（上限 100 条），保存问题、回答、回答方式、引用、提示、来源标题与检索/生成/总耗时；离线回退的本地摘录同样保存并标注 `local-extractive` / `local-guidance`；不上传服务器、未加密。示例咨询记录仅展示字段结构，未保存正文，不能导出或删除。
- 合同审查页每次点击“开始规则审查”或上传文件后会自动把本次结果写入 `fayou.contracts.v1`（上限 100 条），保存命中明细（规则编号、级别、标题、命中原文、条款、建议、法律依据）与评分汇总，**不保存合同原文**；记录页可点击刷新重新读取。存储不可用时同样退化为当前页面内存并提示。
- 记录页同时展示标注“示例”的演示记录；示例仅用于展示字段结构，未保存正文或命中明细，不能下载、编辑、导出或删除。合同记录页的本机统计、风险分布只基于本机记录，导出汇总会标注每条为“本机”或“示例”。
- 外部大模型可能接收问题、历史和检索片段，未经同意不要发送真实材料。导出 HTML 已对标题和正文做转义。

## 案例与课堂的来源

案例库和小课堂共用 `src/data/casebook.ts` 中的 36 个案件，覆盖 7 个案例分类、11 个学习主题。`src/data/caseSources.ts` 记录 24 篇公开材料，包括多案合集、政务平台发布的报道和警方提醒。两页展示的是同一批案件。问答检索使用独立的 `knowledgeArticles` 文章集，不把这批案例计为已检索文章。

- 日期取自来源网页。合集按“原文定位”查找，站内序号仅供导航。部分来源未披露案号或裁判文书全文。问答中的案例卡片只展示摘要与来源字段，点击可跳转案例库核对；案例是历史事件摘要，不当然适用于其他事实。
- 案情和处理结果为摘要，区分判决、裁定、仲裁、调解、不起诉及警方劝阻。判断题、解析与练习由本站编写，历史案件需结合当时背景阅读。
- 阅读摘要与答题可离线进行。查看外部原文需要联网。收藏仅存于本机浏览器，禁用本地存储时只在当前页面有效。
- 运行 `.\run.cmd test`（其中包含案例与课堂数据校验）；如需联网核对，运行 `node --experimental-strip-types scripts/check-casebook.mjs --online` 可检查原文标题、发布日期和已收录的案号，内容准确性仍需人工复核。

## 项目结构

```text
src/
├─ assets/          # 离线中国地图 GeoJSON
├─ components/      # 页面标题、ECharts 容器、统计卡片
├─ composables/     # 对话状态、API 请求、离线回退
├─ data/            # 公开案例、民法典 1260 条原文、配套课程及其他模块模拟数据
├─ layouts/         # 深色侧栏与顶部导航布局
├─ router/          # 14 个业务路由
├─ styles/          # 全局视觉系统与响应式样式
├─ utils/           # 检索（rag / caseRetrieval / statuteRetrieval / legalPipeline）、文书/合同/咨询/学习/测评/日历/资料本机存储、合同规则与导出工具
docs/eval/          # 真实评测结果与摘要（原始 JSON + 说明）
└─ views/           # 14 个业务页面
scripts/            # Node API、启动、校验（案例、法条）、检索评测（rag-eval / rag-eval-hard）与浏览器流程测试脚本
public/             # PWA 清单、图标、Service Worker 源文件
```

## 技术文档

- 技术文档 PDF（22 页，A4，2026-12-20 版）：`docs/technical/法佑青年-大学生普法Agent-技术文档.pdf`
- 源文件与配图：`docs/technical/法佑青年-技术文档.html`、`docs/technical/assets/`；重新生成：`.
un.cmd run docs:pdf`（使用项目内 Chromium 打印，需要已安装测试浏览器）。
- 文档内容覆盖概述、需求、架构与选型、证据约束 RAG / Function Calling / 合同语义补充、核心功能、49 项测试与 24 题真实问答对比、部署与限流、创新与价值、未测项与路线图；所有数字均来自真实代码与实测记录。

## 团队信息

- 所属院校：武汉晴川学院
- 指导老师：张倩、肖慧
- 参赛成员与分工（依据作品介绍与当前实际开发内容初步整理，可按团队实际情况调整）：
  - **孙一航（项目负责人 / 主力开发）**：需求分析与方案设计；前端页面与交互实现；Node 问答接口、检索与法条库（BM25F / 领域词表 / 民法典精确匹配 / 流式回答 / 失败回退）；本机持久化、测试与离线构建。
  - **谭焱明（数据与内容建设）**：公开案例与配套普法课堂资料整理；民法典法条数据导入与来源核对协助；知识库内容校对与分类维护。
  - **肖钜鹏（测试与材料）**：功能与兼容性测试、桌面/移动端与离线版回归记录；技术文档与演示材料整理协助。

## 演示建议

1. 从首页查看本机统计卡、咨询趋势与最近动态（首次打开为空属正常，完成咨询/文书/合同/测评后会显示对应记录）；鼠标悬浮地图点位可见其为固定演示数据。
2. 进入 AI 普法 Agent，点击快捷问题并发送，观察回答以真实 SSE 流式逐字出现，检查本次回答模式、知识来源与关联公开案例卡片；点击案例可跳转案例库；随后到“法律咨询记录”回看该轮问答、模式与耗时。
3. 进入法律文书生成，生成后点击“编辑正文”修改内容，保存到本机记录，再到“文书生成记录”查看、继续编辑或下载（注意示例记录不可编辑下载）。
4. 在合同审查页点击“开始规则审查”，展示本地规则命中的高风险条款、修改建议与原文高亮；再到“合同审查记录”查看本机记录与命中明细（示例记录不可导出或删除）。
5. 进入普法测评，点击“体验示例答案”后提交，展示得分、错题解析与按作答统计的能力画像。
6. 可直接问“民法典第20条是什么”，查看法条原文卡片、官方来源链接与回答中的法条引用。
7. 进入普法测评点击“体验示例答案”并提交，查看本机测评档案（右上角“测评档案”）；进入普法小课堂打开一节课并“标记已学”；进入法律日历订阅节点提醒；在个人中心修改显示名称并保存后刷新，资料仍保留；返回首页查看统计与最近动态。

> 系统内法律结论、文书及审查报告均为演示内容，仅用于普法学习参考，不构成正式法律意见。
