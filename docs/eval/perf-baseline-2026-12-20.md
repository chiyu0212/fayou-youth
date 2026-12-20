# 前端性能基线：Element Plus 按需引入前后对比（2026-12-20）

> **口径**：同一台机器、同一份业务源码，仅对比「全量引入 Element Plus + 全量 293 个图标」与「按需组件 + 94 个实际引用图标」的构建产物与本地冷加载。产物体积为确定值；浏览器加载时间为 `vite preview` 下项目内 Chromium 无缓存上下文 3 次采样中位数，受本机负载影响有波动（同配置多次运行相差数十毫秒），**不等同于 Lighthouse 评分或真实网络用户体验**。
> 原始数据：`perf-report-before-2026-12-20.json`、`perf-report-after-2026-12-20.json`；复现命令：`.\run.cmd run build` 后 `.\run.cmd run perf:report -- --out docs/eval/perf-report.json`。

## 1. 改动内容

- 安装 devDependency `unplugin-vue-components@32.1.0`。
- `vite.config.js`、`vite.config.offline.js` 均注册 `Components({ dts: false, resolvers: [...ElementPlusResolver({ importStyle: false })] })`。
  - 注意：新版 `ElementPlusResolver()` 返回「组件解析器 + 指令解析器」数组，需展开到 `resolvers` 同一层；嵌套一层会导致模板 `<el-*>` 不解析。
- `src/main.ts` 移除 `import ElementPlus from 'element-plus'`、`import 'element-plus/dist/index.css'` 与 `app.use(ElementPlus)`；改为在 `main.css` **之前**统一引入用到的 20 个组件样式入口 + `message` / `message-box` / `base`（共 22 条），保持 `main.css` 对 `.el-button`、`.el-dialog` 等覆盖规则的层叠顺序。
- 图标按需注册：新增 `src/utils/elementIcons.js`，从 `@element-plus/icons-vue` 显式导入源码实际引用的 **94 个图标**（模板标签 + `icon: 'Xxx'` 等字符串动态图标），不再 `import * as` 全量注册 293 个图标。
- 新增 `scripts/element-icons.test.mjs`（1 项）：扫描 `src` 中所有八位以上 PascalCase 模板标签与字符串，校验没有漏注册的 Element Plus 图标，且注册数量少于全量（防回归为全量引入）。
- 新增 `scripts/perf-report.mjs` 与 `run.cmd run perf:report`：统计 `dist` 产物体积（原始/gzip），并启动 `vite preview` 用项目内 Chromium 采集首页与 Agent 页冷加载指标。
- 尝试过取消 `manualChunks` 中的 Element Plus 独立分包、让 Rollup 自然拆包：结果所有第三方库合并成 `vendor` 1,112 KiB，首屏 JS encoded 反而从 813.4 KB 变为 814.3 KB，并触发 >1000 kB 告警；**已回退**，保留 `vendor-element-plus` 独立分块。

## 2. 构建产物体积

| 指标 | 改造前 | 改造后 | 变化 |
| --- | --- | --- | --- |
| JS 原始总量（32 个文件） | 3,297.6 KiB | 3,185.6 KiB | **-112.0 KiB（-3.4%）** |
| JS gzip 总量（level 9） | 1,056.6 KiB | 1,027.0 KiB | -29.6 KiB（-2.8%） |
| CSS 原始总量（17 个文件） | 574.8 KiB | 371.1 KiB | **-203.7 KiB（-35.4%）** |
| CSS gzip 总量 | 92.8 KiB | 65.6 KiB | -27.2 KiB（-29.3%） |
| `vendor-element-plus.js` | 938.5 KiB（gzip 287.4） | 825.4 KiB（gzip 256.7） | -113.1 KiB（-12.1%） |
| `vendor-element-plus.css`（构建日志口径） | 361.3 kB（gzip 49.6） | 152.8 kB（gzip 20.1） | 约 -57.7%（gzip -59.5%） |
| 离线单文件 `法佑青年-离线版.html` | 3.78 MB（3,956.53 kB；gzip 1,143.62 kB） | 3.47 MB（3,638.60 kB；gzip 1,088.37 kB） | **-0.31 MB（-8.0%）；gzip -55.25 kB（-4.8%）** |
| `index-*.js` 入口 | 53.1 KiB（gzip 21.0） | 53.1 KiB（gzip 21.7） | 基本不变（组件样式/引用在各路由块） |
| `Dashboard` / `Agent` 路由块 | 597.0 / 549.0 KiB | 597.0 / 549.0 KiB | 基本不变（含地图 GeoJSON / 民法典数据） |

> 说明：总 JS 只降约 3.4%，因为剩余体积主要来自实际使用的重型组件（table、date-picker、select、dialog、form、pagination 及其依赖 popper/dayjs 等）与 94 个图标；CSS 降幅更明显（全量 Element Plus 样式 → 仅用到的 20 个组件样式）。

## 3. 本地首屏冷加载（`vite preview` + Chromium，3 次中位数）

| 页面 | 指标 | 改造前 | 改造后 |
| --- | --- | --- | --- |
| 首页 `/#/` | JS encoded / decoded | 843.3 KB / 2,510.5 KB | **813.4 KB / 2,398.7 KB** |
| 首页 `/#/` | CSS encoded / decoded | 54.4 KB / 382.8 KB | **26.9 KB / 179.2 KB** |
| 首页 `/#/` | FCP / DOMContentLoaded / load | 556 ms / 140 ms / 169 ms | 596 ms / 155 ms / 191 ms |
| Agent `/#/agent` | JS encoded / decoded | 591.5 KB / 1,947.4 KB | **561.5 KB / 1,835.6 KB** |
| Agent `/#/agent` | CSS encoded / decoded | 56.9 KB / 397.6 KB | **29.4 KB / 194.0 KB** |
| Agent `/#/agent` | FCP / DOMContentLoaded / load | 388 ms / 138 ms / 156 ms | 364 ms / 119 ms / 139 ms |

- 两次同配置重复运行（改造后）结果为：首页 FCP 588–616 ms、DCL 132–155 ms；Agent FCP 364–384 ms、DCL 119–136 ms。本机合成加载时间处于噪声范围，**不能据此宣称 TTI/首屏时间显著缩短**；可确定的是传输负载下降（首页/Agent 首屏 JS 约 -30 KB、CSS 约 -27.5 KB，CSS 传输体积约减半）。
- 首页仍会加载 `vendor-element-plus`（约 825 KiB 原始）与 `vendor-echarts`（约 569 KiB 原始，Dashboard 地图与图表），这两项是后续继续压缩体积的主要对象（需按组件/图表进一步拆包或替换重型组件）。

## 4. 功能与样式回归验证

- `run.cmd test`：65/65 通过（原 64 项 + 图标按需注册覆盖测试 1 项）。
- `run.cmd run lint`、`typecheck`、`format:check` 通过。
- `run.cmd run build`、`build:offline`（3.47 MB）、`test:offline` 通过（`errors: []`、`failedRequests: []`，离线首页 3 个 canvas，咨询/文书/合同/记录流程通过）。
- `run.cmd run test:documents`（5174 开发服务 + Chromium）通过：文书保存/更新/删除、合同记录诚实性、390px 溢出为 0、案例跳转正常、`errors: []`。
- 浏览器逐页检查（5174，新配置）：14 条业务路由全部打开，未解析的 `<el-*>` 标签数量均为 **0**，均有 SVG 图标渲染；无页面错误或控制台错误。
- 样式覆盖顺序核验：`main.css` 中 `.el-button` 覆盖生效（计算高度 35px、圆角 8px），知识文章弹窗 `.el-dialog` 计算圆角 16px，`ElMessageBox` 确认框圆角 14px，`ElMessage` 提示条（`复制`操作触发）显示为 `fixed` 且 text 为“回复内容已复制”；说明组件样式在 `main.css` 之前加载、消息/消息框样式已引入。
- 移动端 390px：首页、Agent、合同、知识库 4 页横向溢出均为 0，未解析 `<el-*>` 为 0。

## 5. 剩余边界与后续

- `vendor-element-plus` 仍约 825 KiB（gzip 257 KiB），主要来自 `el-table`、`el-date-picker`、`el-select`、`el-dialog`、`el-form`、`el-pagination` 及其依赖；进一步优化需按路由/组件异步拆包或替换重型组件，本轮未做。
- 未做真实网络限速场景（Slow 3G/4G）与 Lighthouse 评分；本地加载时间里包含机器波动，报告中仅以体积下降为确定结论。
- 新增图标若使用动态字符串（如 `icon: 'Xxx'`），需同步加入 `src/utils/elementIcons.js`；`scripts/element-icons.test.mjs` 会扫描拦截遗漏，但扫描基于源码文本，若通过拼接字符串生成图标名需手动维护。
- 本轮未重新发布公网演示；也未重做技术文档 PDF（仍为旧数据）。
