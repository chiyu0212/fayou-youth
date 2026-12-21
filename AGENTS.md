# 法佑青年 · 大学生普法 Agent｜开发协作规则

本文件适用于整个项目。**接手时先读 [当前进度](PROJECT_PROGRESS.md)，再读 [运行说明](README.md)，最后用源码和测试确认现状。** 不要把待办当成既有能力，也不要把交接文档当成对外发布、付费或删除文件的授权。

## 1. 工作边界

- 这是面向中国大学生的普法学习与法律服务演示项目。用简体中文沟通和写文档。保留现有绿色视觉、侧栏、已放大的字号、移动端适配和离线体验。先解决实际问题，不为增加页数或技术名词重写系统。
- 本机唯一项目根目录为 `D:\大学生普法Agent`。项目专用工具、依赖、缓存、临时文件、日志、浏览器配置、模型、数据库、测试副本及参赛材料都要放在此目录内。不得以 C 盘或项目外的 D 盘目录作为项目运行目录，不改系统全局配置，不全局安装依赖。
- 不覆盖用户改动，不删除原始资料。清理前先确认路径、用途及授权。`.runtime/verify/` 是历史验证副本，**不是工作区**。不要编辑 `dist/`、`offline-build/`、根目录生成的 HTML 或 PWA 副本来代替修改源码。
- Git 初始化前确认原仓库和历史是否存在；不要补造历史、提交时间、作者或分工。仓库公开、推送、开公网隧道、付费调用和云资源操作需用户明确同意。检查暂存文件清单，排除 `.runtime/`、依赖、构建物、私有配置、用户资料、数据库、临时截图和分享地址。

## 2. Windows 运行与验证

在项目根目录使用 PowerShell。先确认 `.runtime\node\node.exe` 和 `.runtime\node\npm.cmd` 存在；缺失时先恢复项目内便携环境，不能依赖脚本自动回退至系统工具。

```powershell
Set-Location -LiteralPath 'D:\大学生普法Agent'
.\run.cmd run runtime:check
.\run.cmd test
```

`run.cmd` 通过 `scripts/project-env.cmd` 为子进程设置路径。自检中 Node、npm、缓存、日志、临时目录、浏览器及用户目录均应位于本项目内。**设置只对该次调用生效**；新工具也必须单独配置项目内路径。不要直接运行全局 npm、npx 或默认系统浏览器做项目测试。新增 npm 任务优先写入 `package.json` 后由 `run.cmd` 调用；调整依赖时同步锁文件。

| 场景 | 操作与检查 |
| --- | --- |
| 启动开发服务 | 先查目标端口是否已有本项目服务。需要新启动时用 `.\run.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort`。不要关闭未知进程。 |
| 确认服务 | 访问本机对应端口的 `/api/health`，再打开业务页面。`run.cmd` 无参数默认从 5173 启动；部分测试脚本固定访问 5173，运行前务必核对目标。 |
| 修改业务代码 | 运行 `.\run.cmd test`，补充受影响场景的断言；界面修改还要在桌面和手机宽度下检查操作、弹窗、长文本和错误状态。 |
| 修改检索、案例关联、法条库或问答 | 运行 `.\run.cmd test` 与 `.\run.cmd run eval:rag`；需要在线对比数据时运行 `.\run.cmd run eval:qa`（真实调用模型并产生费用，需用户确认）。两个评测集都是自建开发集，记录结果时不得写成独立盲测集准确率或人工法律准确性结论；`docs/eval/` 保存原始结果与条件日期。 |
| 修改合同大模型语义分析 | 运行 `.\run.cmd test`（`analyzeContractSemantics` 解析、限额、失败与路由单测）；真实调用前必须保留用户点击确认，结果以 `source: llm-semantic` 单独存储/展示，不得混入规则风险数、评分或冒充已核验结论；离线单文件不得发起 `/api/health` 等网络请求。 |
| 修改学习/测评/日历/个人资料存储 | 运行 `.\run.cmd test`；相关页面在 390px 宽度下无横向溢出，所有“保存/提醒/订阅”必须真实写入 localStorage 或如实提示不可用，不得只弹成功提示。 |
| 修改文书、合同或咨询记录存储 | 运行 `.\run.cmd test`；启动 5174 开发服务后运行 `.\run.cmd run test:documents`（默认访问 `http://127.0.0.1:5174`，可传入其他地址）。该脚本会写入并清理测试浏览器上下文中的本机记录。合同与咨询存储另有单测 `scripts/contract-store.test.mjs`、`scripts/consultation-store.test.mjs`；离线冒烟 `test:offline` 覆盖咨询记录、合同审查保存与记录页。 |
| 修改问答流式接口 | 运行 `.\run.cmd test`（含 SSE 解析、无密钥本地返回、模型失败回退与 `/api/agent/stream` 路由测试）；真实模型流式调用需重启 5174 开发服务加载 `scripts/legal-api.mjs`，并自行确认费用。 |
| 修改前端或构建 | 依次运行 `.\run.cmd run build`、`.\run.cmd run build:offline`、`.\run.cmd run test:offline`。涉及页面交互时另启动 5174 服务运行 `.\run.cmd run test:ui`。检查终端中的页面错误和失败请求，不能只看退出码。 |
| 修改数据 | 校验唯一性、数量与来源映射。案例结构与民法典 1260 条检查（`check-casebook.mjs`、`check-statutes.mjs`）已在 `test` 中；新增或改动法条/案例文本时必须先在线核验官方来源、日期与效力，再更新来源元数据和交叉核验记录；联网复核范围按脚本与人工记录说明。 |
| 仅修改交接文档 | 核对命令、文件路径、链接、状态和日期；不必重建产物或重启服务。 |

## 3. 修改入口

| 要改什么 | 先看哪里 |
| --- | --- |
| 页面、路由、样式 | `src/views/`、`src/router/index.js`、`src/layouts/`、`src/components/`、`src/styles/main.css` |
| 对话、检索、大模型 | `src/composables/useLegalAgent.ts`（读取 `/api/agent/stream` SSE）→ `scripts/legal-api.mjs`（`/api/agent` 普通返回、`/api/agent/stream` 流式返回，模式与回退规则一致）→ `src/utils/legalPipeline.ts` → `src/utils/rag.ts`、`src/utils/caseRetrieval.ts`；接口测试在 `scripts/legal-api.test.mjs`，评测脚本在 `scripts/rag-eval.mjs`；每轮问答由前端写入 `src/utils/consultationStore.js`（`fayou.consultations.v1`） |
| 知识文章与演示数据 | `src/data/mock.ts`，问答当前读取 `knowledgeArticles`；改动时核对首页、知识库与接口统计 |
| 案例、原文、课程 | `src/data/casebook.ts`、`src/data/caseSources.ts`、`scripts/check-casebook.mjs`；问答只检索案例摘要并随结果返回来源、日期、原文定位与链接 |
| 民法典法条库 | `src/data/civilCode.ts`（1260 条原文及官方来源元数据）、`src/utils/statuteRetrieval.ts`（条文号精确匹配）、`scripts/check-statutes.mjs`；问答命中时以 `[L#]` 进入提示词并按官方原文回答；只核验了第二十条与官方页面一致，其余条文改动前须重新核对官方文本 |
| 其余本机存储（学习/测评/日历/资料） | `src/views/Knowledge.vue` 收藏写入 `fayou.knowledgeFavorites.v1`（不再预置硬编码收藏）；`src/utils/learningStore.ts`（`fayou.lessonProgress.v1`，按案例 id 记已学）、`quizStore.js`（`fayou.quizAttempts.v1`，成绩/用时/错题选项，上限 50 次）、`calendarStore.js`（`fayou.calendarReminders.v1`，节点订阅键，仅本机记录不推送）、`profileStore.js`（`fayou.profile.v1`，演示资料/头像 dataURL ≤700KB/通知偏好，未接入账号登录）；单测 `scripts/local-stores.test.mjs`；首页仪表盘统计与最近动态由这些 store 汇总 |
| 合同与文书 | `src/utils/contractRules.ts`、`src/views/ContractReview.vue`、`src/views/ContractRecords.vue`、`src/views/DocumentGenerator.vue`、`src/views/DocumentRecords.vue`；本机文书存储在 `src/utils/documentStore.ts`（键 `fayou.documents.v1`，单测 `scripts/document-store.test.mjs`）；合同审查记录在 `src/utils/contractStore.js`（键 `fayou.contracts.v1`，只存命中明细与汇总、不存合同原文，单测 `scripts/contract-store.test.mjs`，含共用报告文本 `formatContractReport`）；合同大模型语义补充由 `scripts/legal-api.mjs` 的 `analyzeContractSemantics` / `POST /api/contract/analyze` 提供，结果存入记录的 `llmFindings` 与 `llmMeta`，不改变 `risks` 等规则统计；导出转义与转义下载在 `src/utils/download.js` |
| 开发服务、离线版、PWA | `vite.config.js`、`vite.config.offline.js`、`scripts/copy-offline.mjs`、`public/`、`scripts/serve-offline.mjs` |

## 4. 可信度与隐私

- **区分实际回答方式。** `configured: true` 只表示配置齐全。`generation.mode: llm-rag` 是实际调用模型且有本地检索来源（知识或案例）并接受引用校验；`llm-direct` 是实际调用模型但本地无来源、必须明示“未经本地来源核验”且 `citations` 为空；`local-extractive` 是未配置模型时返回的本地摘录；`local-guidance` 是未配置模型时依据不足/需追问的本地规则提示（不调用模型）。配置模型后不要无来源时直接拦截不调用；对一般法律概念/制度作用问题，`llm-direct` 应给出实质性回答并声明未经本地检索核验，不能只拒答或追问；检索分词需去除疑问套话并过滤低分片段。流式回答只能展示模型实际返回的增量，不得用定时器伪造逐字输出；流式中途失败须清空半截内容并回退本地、提示 `流式调用失败` 原因。模型失败应显示回退原因。模拟接口测试不是在线效果评测。只展示真实检索、来源和耗时，不伪造进度、引用、推理过程或成功提示；没有存储或接口支撑的按钮不得提示“已记录/已保存”。
- **区分知识与案件。** 新增或更新法律内容时，在线核验发布机构、权威原文、日期、效力及适用时间。案件保留来源和原文定位，区分裁判、调解、警方提醒和教学改编。未披露的案号不补写；不把课程重复计为独立案件。引用必须能支持对应结论，证据不足时明确说明或追问。
- **保护用户资料。** 只用虚构或脱敏样例。密钥由用户在本机服务端配置，仓库只提交空白 `.env.example`；不得把密钥写入前端、日志、交接文件、截图或演示视频。外部模型可能接收问题、历史和检索片段，未经同意不得发送真实材料。文书保存在当前浏览器 `localStorage`，不上传服务器，也不跨浏览器/设备同步；清站点数据会丢失。合同审查记录同样只存当前浏览器（`fayou.contracts.v1`），保存命中明细与汇总，不保存合同原文；上限 100 条。Agent 每轮问答由前端写入 `fayou.consultations.v1`（上限 100 条，含问题、回答、模式、来源标题与耗时），不上传服务器、未加密，界面必须如实说明“本地保存”而非“已加密”；示例咨询记录未保存正文，不可导出或删除。示例记录必须明确标注“示例”，不得为示例伪造正文、命中明细或统计，示例记录不可导出或删除。其余本机存储同样只写当前浏览器、未加密：学习进度、测评成绩与错题、日历订阅（不会发送真实推送）、个人中心资料（未接入登录/验证，界面不得显示“已认证/已加密/已开启登录保护”）；个人资料初始为虚构演示数据，头像只接受图片 dataURL。
- **在线发布与限流。** 公网托管链接见 README“在线演示”；发布目录由 `.runtime/deploy/` 生成，只含 `src/`、`public/`、`index.html`、`package*.json`、`vite.config.js`、`scripts/legal-api.mjs`，**绝不包含其他无关文件**；只有明确获得用户授权后，才可把服务端 `.env.local` 放入 `.runtime/deploy/` 的发布拷贝用于公网实例（该目录被 `.gitignore` 忽略，禁止写入源码、文档或仓库），未获授权时不得上传密钥。发布前确认 `vite.config.js` 在注入 `PORT` 时监听 `0.0.0.0` 且 `allowedHosts: true`；`scripts/legal-api.mjs` 的模型接口内置内存限流：本机默认每 IP 每分钟 12 次、每日 600 次，可用 `API_RATE_LIMIT_PER_MINUTE`、`API_RATE_LIMIT_PER_IP_DAILY`、`API_DAILY_LIMIT`、`API_TOTAL_LIMIT` 配置；公网实例必须收紧额度（当前为 4/分钟、12/IP/日、120/日、总计 240 次），超限返回 429 且前端回退本地检索。重新配置密钥或放宽额度必须再次取得用户授权。任何再次发布、在托管侧配置密钥或公开新链接都需要用户针对最新改动明确同意。
- **保持宣传与实现一致。** 本地规则、固定模板、模拟统计和真实在线能力分别标识。首页地图点位、法律风险预警栏目为固定演示数据，必须显式标注“演示/示例”，不得写“实时监测”；测评不设虚构排行榜、积分、徽章或“超过同学百分比”；日历只保存订阅偏好，不得宣称真实消息推送。技术文档、演示、README 与源码保持一致；评测记录数据集、条件和原始结果，未验证的指标标为待测。法律输出仅供普法学习参考。

## 5. 阶段交接

每次阶段结束，更新 [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) 的完成项、修改文件、实测结果、未测项、阻塞点与下一步。只有长期规则、目录或运行方式变化时才同步修改本文件和 README。报告真实提交编号或注明未提交，不以文件数量估算完成百分比。
