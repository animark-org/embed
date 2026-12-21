# 批次 18a：embed 核实（只读审计）

- 基线：embed `origin/main` = `403181d`（与本地 main 一致）；animark-web `origin/main` = `fa425a3`（只用 `git show origin/main:<路径>` 读取，未在其中运行任何命令）。
- 路径约定：`web:` 前缀 = animark-web 的 `origin/main`；无前缀 = 本仓库（`src/…`、`README.md`、`.github/…`）。
- 已定决策（不再讨论）：同源时拒绝加载（保留 `allow-same-origin`）；加 locale；发布前对线上 `list_diagram_types` 核对目录；npm 可信发布并固定 SHA；许可证 MIT；目标版本 1.2.0。

---

## 1. `/embed` 页面：参数、消息、错误码，与 `src/protocol.ts` 对照

### 1.1 URL 参数（`web:src/lib/embed/params.ts:19-44`）

| 参数 | 行为 | 位置 |
| --- | --- | --- |
| `share` | 分享短码；同时支持路径形式 `/embed/<slug>`（`pathSlug` 优先于 `?share`） | `params.ts:24`、`web:src/app/embed/[slug]/page.tsx:10-11` |
| `template` | 内置模板短码 | `params.ts:25,29-30` |
| `mode` | 只有值 `inline` 有效，其他值等于没给 | `params.ts:31` |
| `embedId` | 满足 `^[A-Za-z0-9_-]{1,64}$` 才采用，否则回落 `animark-embed` | `params.ts:34,38`、`DEFAULT_EMBED_ID` `:17` |
| `theme` | `light`/`dark`/`auto`，非法值忽略 | `params.ts:35,39` |
| `chaos` | `1` 或 `true` 为开，其余为关 | `params.ts:40` |
| `controls` | 仅 `0`/`false` 为关，默认开 | `params.ts:41` |
| `autoplay` | 仅 `0`/`false` 为关，默认开（注意 URL 参数全小写，消息字段是 `autoPlay`） | `params.ts:42` |
| **`locale`** | **没有** | 全文无此参数 |
| **`colorMode`** | **没有**（整个 web 的 `src`、`packages` 只在不相关的 runner 视频测试里出现；明暗只有 `theme`） | — |

来源优先级：`share` > `template` > `mode=inline` > none（`params.ts:26-33`），与 SDK `buildEmbedUrl` 一致（`src/index.ts:118-120`）。

### 1.2 处理的消息（`web:src/features/studio/components/EmbedDiagramViewer.tsx:59-83`）

| 消息 | 处理 | 行 |
| --- | --- | --- |
| `animark:init` | 仅内联模式接收 `dsl`；`theme`、`chaos`、`controls`、`autoPlay` 都接收 | `:66-71` |
| `animark:set-dsl` | 仅内联模式生效，分享 / 模板帧忽略 | `:72-73` |
| `animark:set-theme` | 生效 | `:74-75` |
| `animark:set-chaos` | 生效（`setChaos({enabled})`，对象身份即一次请求） | `:76-78`、`:40` |
| 其它 / 字段不合法 | `parseHostMessage` 返回 null，丢弃 | `:63-64` |

**init 能不能带 locale：不能。** `parseHostMessage` 重建消息时只拷贝 `dsl/theme/chaos/controls/autoPlay`，未知字段（含 `locale`）被丢弃（`src/protocol.ts:52-61`，web 的副本同样，见 §5）。

### 1.3 发出的消息与错误码

| 消息 | 何时 | 行 |
| --- | --- | --- |
| `animark:ready` | 监听器挂上后立刻发（不管有没有收到过宿主消息） | `EmbedDiagramViewer.tsx:81` |
| `animark:resize` | 内容高度变化 ≥2px；`unavailable` 时固定 200 | `:50-57`、`:87`、`:19` |
| `animark:error` | 仅在 `source.kind === "unavailable"` 时，`status = source.status ?? 404`，**从不带 `message`** | `:85-90` |

`animark:error.status` 的全部取值（`web:src/app/embed/embed-page.tsx`）：

| status | 条件 | 行 |
| --- | --- | --- |
| 404 | 模板不存在 | `embed-page.tsx:21` |
| 404 | 分享不存在、已取消分享或私有 | `:31`（`failed` 为 false） |
| 404 | 没给 share / template / mode（`{kind:"unavailable"}` 无 status，由 `?? 404` 补上） | `:35`、`EmbedDiagramViewer.tsx:89` |
| 429 | 同一 IP 每 60 秒超过 120 次分享读取（模板不计） | `:27`、`web:src/server/embed/share-limiter.ts:7-9` |
| 503 | 读库抛异常 | `:30-31` |

`mode=inline` 且宿主一直不发 init 时：显示 "Waiting for diagram…"，不报错（`EmbedDiagramViewer.tsx:107-108`）。

### 1.4 与本仓库 `src/protocol.ts` 逐项对照：不一致清单

| # | 项目 | web 的 /embed | 本仓库 | 判定 |
| --- | --- | --- | --- | --- |
| a | `MESSAGE_SOURCE`、`MAX_DSL_LENGTH`(100000)、`MAX_FRAME_HEIGHT`(20000)、embedId 正则、主题集合 | 相同（web 的副本逐行一致，仅第 1 行注释不同） | `protocol.ts:3-5,31` | 一致 |
| b | 消息类型集合（init / set-dsl / set-theme / set-chaos；ready / resize / error） | 相同 | `protocol.ts:19-29` | 一致 |
| c | **locale** | URL 与 init 都没有 | `protocol.ts` 没有 | 双方都缺（已定要加，方案见 §3） |
| d | **错误码 401 / 402 / 403** | 帧**从不发出**（匿名只读公开内容，没有鉴权 / 计划限额路径） | `README.md:80` 声称帧会报 401 / 402 / 403；`src/index.ts:40-42` 有对应文案；`:70` 注释同 | **不一致**：这三个是死代码 / 夸大的文档 |
| e | **错误码 503** | 帧会发（读库故障） | `ERROR_TEXT`（`src/index.ts:39-45`）没有 503，落到通用文案 "This diagram could not be loaded."（`:200`）；README 的 401/402/403/404/429 列表漏了 503 | **不一致** |
| f | `message` 字段 | 帧从不发 | `FrameMessage` 有 `message?`（`protocol.ts:29`），SDK 优先用它（`index.ts:200`） | 无冲突，仅对 /embed 是预留字段；README `:218` 的表没说明这一点 |
| g | URL `autoplay` vs 消息 `autoPlay` | 参数小写，消息驼峰 | SDK 同样区分（`index.ts:125` 对 `protocol.ts:15`） | 一致，但 README `:217`/`:208-216` 表里只写了 `autoPlay`，没说 URL 参数是 `autoplay` |
| h | `/embed/<slug>` 路径短写法 | 支持 | SDK、README 均未使用或提及 | 文档缺项（不是错误） |
| i | `mode` 取值 | 只认 `inline` | SDK 只发 `inline`（`index.ts:120`） | 一致 |
| j | 无效 `theme` 参数 | 忽略，回落文档自带主题或 light（`EmbedDiagramViewer.tsx:99`） | SDK 只发合法值 | 一致 |
| k | `chaos` 对不支持类型的处理 | 帧自己决定 | SDK 对已知不支持类型提前不发（`index.ts:31-35,123`）；依赖本仓库的 `catalog.generated.ts`，web 副本没有这套 | 一致，但目录在 web 与本仓库各有一份来源，见 §5 |
| l | 帧高度上限 | `MAX_AUTO_FRAME_HEIGHT = 1400`（`web:src/lib/embed/frame-height.ts:4`） | SDK 接受到 20000（`protocol.ts:77`） | 兼容（SDK 范围更宽） |
| m | 协议文件的唯一来源 | web 直接 import **自己仓库里的** `packages/embed/src/protocol.ts`（`params.ts:2`、`EmbedDiagramViewer.tsx:6`） | 本仓库 `protocol.ts:1` 注释写 "The /embed page speaks the same protocol, so changes must stay compatible" | **风险**：协议有两份拷贝，改本仓库不会自动到 web；加 locale 必须两边各改一次（§3、§5） |

---

## 2. `/embed` 的安全头与 postMessage 来源核对

**响应头**（`web:next.config.ts:23-42`）：

- `/embed` 与 `/embed/:path*`：`Content-Security-Policy: frame-ancestors *`（`:25,39-40`），**不带** `X-Frame-Options`。
- 其余所有路由：`X-Frame-Options: SAMEORIGIN`，用负向前瞻排除 embed（`:38`，`/((?!embed$|embed/).*)`）。
- 所有路由（含 /embed）还有 `X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy: camera=(), microphone=(), geolocation=()`、HSTS（`:30-36`）。
- **没有其他 CSP 指令**：只有 `frame-ancestors *`，没有 `script-src`/`default-src`/`connect-src`。`web:vercel.json` 没有 headers 配置；`web:src/proxy.ts` 不加安全头（注释 `:7` 说明 /embed 不需要会话）。
- **是否允许任意站点嵌入：是**，`frame-ancestors *` 是有意设计（`next.config.ts:24` 的注释）。内容边界靠"只读公开分享 + 内置模板"，分享经匿名身份读取（`embed-page.tsx:1`）。

**postMessage 来源核对（帧侧，`EmbedDiagramViewer.tsx`）**：

1. 只在被嵌入时工作：`window.parent === window` 直接返回（`:60`，`post` 也有同样判断 `:47`）。
2. 收消息只认 `event.source === window.parent`（`:62`）；**不检查 `event.origin`**——任何能嵌入它的站点都是合法父窗口，与 `frame-ancestors *` 一致。
3. 之后用 `parseHostMessage` 校验 `source === "animark"`、`embedId` 与页面 URL 的 embedId 完全相同、字段类型与 DSL 长度（`:63`，`protocol.ts:41-71`）。embedId 不是秘密，只用于区分同页多个实例。
4. 回信目标 origin：初始为 `"*"`（`:43`），收到第一条合法消息后改成该消息的 `event.origin`（`:65`；origin 为 `"null"` 或空时保持上次的值）。每条合法消息都会更新，不是"首次钉死"。
5. 因此 **`animark:ready`（`:81`）和早期的 `animark:error`（`:89`）一定用 `"*"` 发出**（此时还没收过宿主消息）。泄露内容仅为 embedId + "ready"/状态码，没有 DSL 或文档数据；宿主 DSL 只会在收到宿主消息之后才以其 origin 回信。风险可接受，但这是 SDK 无法靠"帧只回给我"来防范的点，SDK 侧的防线是它自己的检查（`index.ts:194`：来源窗口 + `event.origin === origin` + embedId）。
6. 帧对宿主的信任：宿主能改 DSL 的前提是 `mode=inline`；分享 / 模板帧忽略 `dsl`（`:67,73`）。宿主可以让帧渲染任意 DSL，但这本来就是内联模式的目的，渲染在帧自己的 origin 里（需要 §6 的同源拒绝来保证 sandbox 有意义）。

**与 SDK 侧的对照**：SDK 的 `sandbox` 含 `allow-same-origin`（`src/index.ts:224`），嵌入页与 `baseUrl` 同源时 sandbox 失效，见 §6。oEmbed 返回的 iframe 也带同样的 sandbox（`web:src/lib/embed/oembed.ts:43`），而 README/文档站的"纯 iframe"示例没有 sandbox（`README.md:200`、`web:src/features/docs/data/pages/embed.ts:77-78`）——三处不统一，见 §4。

---

## 3. locale：`/embed` 不支持，小 PR 方案（不动手）

**现状**：`/embed` 完全没有 locale 概念。语言由 `ReadOnlyDiagramShell` 在每次 `project` 变化时调 `useStudioStore.getState().hydrateLocale()` 决定（`web:src/features/studio/components/ReadOnlyDiagramShell.tsx:109-110`），它读 `localStorage["animark-studio-locale"]`，没有就按 `navigator.language`（以 `zh` 开头 → `zh-CN`，否则 `en`）（`web:src/lib/i18n/core.ts:44-59`）。跨站 iframe 里存储通常被分区，实际等于只看浏览器语言。语言影响两处：控件等界面文字（`useT`，`web:src/features/studio/i18n/index.ts:23-24`）和画布内置文字 / 双语 DSL `‹en¦中›`（`use-animark-engine.ts:147,230,435`，`canvasLocale` 在 `create-studio-engine.ts:8`）。

**要改的地方**（animark-web 一个小 PR，约 7 个文件）：

1. **参数解析** `web:src/lib/embed/params.ts`
   - `EmbedParams` 加 `locale?: Locale`；解析 `one("locale")`，用 `isLocale`（`web:src/lib/i18n/core.ts:28`）校验，`zh` / `zh-*` 可经 `detectInitialLocale`（`:45`）归一为 `zh-CN`，非法值忽略（不报错，回落现有行为）。
   - `params.spec.ts`（`web:src/lib/embed/__tests__/params.spec.ts`）加用例：合法、`zh`、非法、缺省。
2. **协议与 init 消息** `web:packages/embed/src/protocol.ts`（web 的副本）+ 本仓库 `src/protocol.ts`，两份同步改
   - `export type EmbedLocale = "en" | "zh-CN"`，`EmbedSettings.locale?: EmbedLocale`，`isEmbedLocale`，`parseHostMessage` 的 init 分支加 `if (isEmbedLocale(m.locale)) message.locale = m.locale`（`protocol.ts:56` 之后）。是否同时加 `animark:set-locale`：建议加，与 `set-theme` 对称，SDK 的 `setLocale()` 用得上；不加也可，init + 重载足够。
   - 向前兼容：旧帧丢弃未知字段（`protocol.ts:54-60`），新 SDK 配旧帧不会出错，只是 locale 不生效；因此**发布顺序：先 web，后 SDK 1.2.0**。
3. **传给渲染器** `web:src/features/studio/components/EmbedDiagramViewer.tsx`
   - 新增 `locale` state，初值 `options.locale`；init 里 `if (message.locale) setLocale(message.locale)`（`:66-71`）；把它放进 `frame`（`:103`）。
   - `web:.../ReadOnlyDiagramShell.tsx:109-110`：`frame.locale` 存在时用它代替 `hydrateLocale()`，否则保持原样。**关键点**：该 effect 每次 `project` 变化都会覆盖 store 里的 locale，若只在 viewer 里 `setState` 会被覆盖。
   - `web:src/features/studio/stores/use-studio-store.ts` 新增不落盘的动作（如 `applyEmbedLocale`）：`applyDocumentLang` + `set({locale})` + `usePreferencesStore.setState({locale})`，**不调用** `saveClientLocale`（`setLocale` `:265-272` 会写 localStorage，嵌入不能改访客自己的偏好）。画布语言会经 `use-animark-engine.ts:435` 自动跟随。
4. **帧自己的文案**：`EmbedDiagramViewer.tsx:107-108` 的 "Waiting for diagram…"、"This diagram is not available."、"Too many requests…" 与 `lang="en"` 写死；改为 `translate(locale, key)`，在 `i18n/en.ts` 与 `zh.ts` 各加 3 个 key（`i18n.spec.ts:27-68` 会检查两种语言键与占位符对齐）。徽标 "Powered by Animark"（`:121`）可保持品牌原文。
5. **文档站**：`web:src/features/docs/data/pages/embed.ts:106-118` 的属性表加一行 `locale`（等 SDK 1.2.0 发布后再合，避免文档先于包）。
6. **e2e**：`web:tests/e2e/embed/embed-widget.spec.ts` 加一条 `?locale=zh-CN` 的断言（不可用占位文案为中文）。
7. **SDK 侧（本仓库，1.2.0）**：`locale` 选项 / `locale` 属性，`buildEmbedUrl` 写 `locale=`，`sendInit` 带 `locale`，React / Vue 透传，README 与文档表更新。

不做：不新增 `colorMode`（已有 `theme`）；不改 `frame-ancestors`。

---

## 4. 文档站嵌入页 vs 本仓库 README：逐条对照

对象：`web:src/features/docs/data/pages/embed.ts`（下称"文档页"）对 `README.md`。

**选项表**（文档页 `:104-118` ↔ README `:57-71`）

| # | 差异 |
| --- | --- |
| 1 | 文档页只有 9 个元素属性，**缺**：`lazy`、`title`、`onReady/onResize/onError` 等 JS 选项（README `:70-71`）；也没有"属性 ↔ JS 选项"的对应列。 |
| 2 | `chaos`：README 说明"不支持 Chaos 的内联类型会忽略"（`:66`），文档页只写"默认开启故障演练"（`:113`）。 |
| 3 | `base-url`：README 写明"仅 http / https、默认 https://www.animark.org"（`:69`），文档页只写"指向其他 Animark 部署"（`:116`）。 |
| 4 | `height`：二者一致（省略则自适应）；README 另说明固定高度时仍触发 `onResize`（`:78`）。 |
| 5 | 两边都没有 `locale`（待 1.2.0，§3）。 |

**事件表**（README `:73-82`）：文档页**整张缺失**——没有 `onReady/onResize/onError`、DOM 事件 `animark:resize` / `animark:error`、Vue `@ready/@resize/@error`、错误对象 `{code, status, message}` 与错误码。同时 README 自己的错误码列表有误（§1.4 d、e）。

**框架示例**

| 示例 | 文档页 | README | 差异 |
| --- | --- | --- | --- |
| Web Component | `:7-18` | `:24-40` | 文档页缺三行 HTML 注释；内容等价 |
| JS API `createAnimarkEmbed` / `setDsl` / `setTheme` / `setChaosMode` / `destroy` | **无** | `:44-55` | 缺；"setDsl 在 share/template 帧上会改为内联帧重载"（`:55`）也缺 |
| React | `:20-24` | `:88-98` | 文档页缺"可在服务端导入、已带 `"use client"`"一段（README `:98`） |
| Vue | `:26-32` | `:100-110` | 一致 |
| Markdown | `:34` | `:112-125` | 文档页缺"页面还必须在客户端加载元素"（README `:125`） |
| Docusaurus | `:36-42` | `:127-137` | **文档页缺 `blog: { remarkPlugins }`**（README `:134`） |
| Nextra | `:44-57` | `:139-159` | 文档页把 `next.config.mjs` 与 `app/animark-element.tsx` 合在一块，缺"从布局使用的客户端组件里加载一次"的说明 |
| VitePress | `:59-75` | `:161-185` | 一致（缺 README `:163` 的"为什么用 markdown-it"一句） |
| 其他 remark 管线（`format: "html"`、插件选项 `format/theme/height/baseUrl`） | **无** | `:187-195` | 缺 |
| 纯 iframe | `:77-78` 用 `?template=…`，无 sandbox | `:200-202` 用 `?share=…`，无 sandbox | 示例不同；二者都没有 sandbox，而 oEmbed 产出的 iframe 有（`web:src/lib/embed/oembed.ts:43`） |
| 手写帧消息协议（`mode=inline&embedId=…`、消息表、示例） | **无** | `:207-227` | 缺 |
| `DIAGRAM_TYPES` / `detectDiagramType` / `supportsChaos` | **无** | `:84-86` | 缺 |
| oEmbed | `:89-95`：写了端点、`maxwidth`/`maxheight`、仅公开分享和内置模板 | `:204`：只给端点 | **文档页更全**，README 缺 `maxwidth`/`maxheight` |

**安全说明**：文档页**没有任何安全 / 隐私段落**。README `:229-237` 的 6 条（联系哪些服务器与 IP / Referer 暴露、自托管、内联 DSL 不进 URL、分享仅限公开、消息校验、sandbox 与"不要把 baseUrl 指向不可信服务器或本页同源"、CSP `frame-src`）全部缺失。

**其他**

- 中文标题 `title: l("Embed diagrams", "文档站嵌入")`（`:82`）：英文是"嵌入图表"，中文却写成"文档站嵌入"，不对应，建议改为"嵌入图表"。
- 安装命令来自 `installCommand("embed")`（`:86`）→ `web:docs/integrations.json:77-81` 的 `npm install {pkg}`，OK；unpkg 示例不固定版本（`:7`、`README.md:25`），二者一致。
- 同源拒绝加载（1.2.0）上线后，README 的 sandbox 一条（`:236`）要改成"同源时 SDK 拒绝加载并回调 `onError`"，文档页要新增该说明。

---

## 5. animark-web 里的 `packages/embed` 旧副本

- **存在**：`web:packages/embed/`，文件：`README.md`、`build.mjs`、`package.json`、`tsconfig.json`、`src/{index,protocol,react,remark,vue}.ts(x)`、`__tests__/{bundle,protocol,remark}.spec.ts`。**没有** `catalog.generated.ts`、`scripts/`、`LICENSE`。
- **版本**：`web:packages/embed/package.json:3` = **1.0.0**，许可证 ISC（`:6`）；npm 上与本仓库均为 1.1.0（`web:docs/redesign/DOCS_AUDIT.md:92`；`web:docs/redesign/BACKLOG.md:258` 已记"版本落后"）。
- **与本仓库差异**（逐文件 diff）：`protocol.ts` 仅第 1 行注释不同（功能一致）；`remark.ts` 一致；`index.ts` 缺目录导出、`detectDiagramType`、`supportsChaos`、`chaosAllowed`、`ERROR_TEXT` 与错误处理；`react.tsx` 缺 `onError` 与更多类型导出；`vue.ts` 缺 `error` 事件。
- **是否仍被构建 / 引用**：
  - **被编译进站点**：`web:src/lib/embed/params.ts:2` 与 `web:src/features/studio/components/EmbedDiagramViewer.tsx:6` 直接 import `packages/embed/src/protocol.ts`，所以 /embed 页面实际使用的是**这份副本的协议**。
  - 类型检查与测试：`web:tsconfig.json:23` 的 `include` 含 `packages/embed/src/**/*`；`web:vitest.config.ts:77` 跑 `packages/embed/__tests__`。
  - 其他引用：`web:docs/integrations.json:77`（manifest 路径，供 `docs:check-install` 读版本）；`web:scripts/home-media-cache.mjs:113`（缓存键范围）；`web:docs/redesign/DIAGRAM_AUDIT.md:129`。
  - **不被构建成包**：根 `package.json` 没有 workspaces，`build` 脚本（`:39`）与 `.github/workflows` 都不调用 `packages/embed/build.mjs`；它的 `dist` 从不生成。
  - 结论：只有 `protocol.ts` 在用，其余是死代码。后续处理建议（不在本批做）：web 改为依赖已发布的 `@animark-org/embed` 的协议导出，或保留单一 `protocol.ts` 并在 CI 里对比两份内容，删除其余文件，同步改 `integrations.json` 的 manifest 路径。**在此之前，协议变更（如 locale）必须在两个仓库各改一次。**

---

## 6. 同源判断：要覆盖的情况与规则建议

**当前状态**：SDK 对 `baseUrl` 只检查协议是 http(s)（`src/index.ts:105-113`），相对路径会按 `window.location.href` 解析（`:107`），所以 `baseUrl="/"` 或 `"."` 会指向本页同源。iframe 的 `sandbox` 含 `allow-same-origin`（`:224`），同源时 iframe 内脚本可以移除自己的 sandbox，保护等于零。README 目前只有一句"不要指向本页同源"（`:236`），代码不拦。

**规则建议**：用 `URL.origin`（协议 + 主机 + 端口，默认端口会被规范化）严格比较，**只在两者 origin 字符串完全相等时拒绝**。

```ts
const base = resolveBase(options.baseUrl);          // 已有：解析并限制 http(s)
if (base.origin === window.location.origin) {
  // 不创建 iframe；onError({ code: "config", message: "baseUrl must not be the same origin as the host page" })，并在占位处显示同样文字
}
```

| 情况 | origin 是否相同 | 处理 |
| --- | --- | --- |
| 同协议、同主机、同端口（含 `https://a.com` 对 `https://a.com:443`，`URL.origin` 会去掉默认端口） | 相同 | **拒绝** |
| `http://a.com` 对 `https://a.com` | 不同 | 允许（浏览器视为不同 origin，sandbox 有效）。混合内容规则由浏览器处理：https 宿主加载 http 帧会被拦，不是 SDK 的责任 |
| 端口不同（`localhost:3000` 对 `localhost:3001`） | 不同 | 允许 |
| 子域名（`docs.a.com` 对 `www.a.com`、`a.com` 对 `www.a.com`） | 不同 | 允许。现代浏览器已默认禁用 `document.domain` 放宽（origin-keyed agent clusters），不构成同源。Cookie 在同站点下共享是另一件事，不在 sandbox 范围内，README 可提示 |
| 本地开发：宿主 `http://localhost:3000`，自托管 Animark 也在 `:3000` | 相同 | **拒绝**（这是最容易踩到的情况：开发者用同一个 dev server 自托管；需在错误信息里提示换端口） |
| 本地开发：`localhost` 对 `127.0.0.1` / `[::1]` | 不同 | 允许（字符串不同即不同 origin） |
| 相对路径 `baseUrl`（`/`、`./x`） | 解析后相同 | **拒绝**（解析在 `resolveBase` 已完成，比较发生在解析之后，因此能覆盖） |
| 宿主是 `file://`、`about:srcdoc` 或自身带 sandbox（`window.location.origin === "null"`） | `"null"` 不会等于任何 http(s) origin | 允许（这类页面本来就没有同源风险） |
| URL 带用户名密码（`https://u:p@a.com`） | `origin` 不含凭据 | 建议同时拒绝带凭据的 `baseUrl`（凭据会被带进 iframe 请求，且没有合理用途）；这是附加规则，不影响同源判断 |
| `baseUrl` 服务端 302 到宿主 origin | 无法在客户端预知 | 不处理，README 写明（SDK 只能检查它自己构造的 URL） |

**落点**：`createAnimarkEmbed` 内、创建 iframe 之前（`load()`，`src/index.ts:218-236`）。在服务器渲染阶段不可执行（`window` 不存在），而 SDK 本来就只在浏览器里创建（`ssr.spec.ts`）。不抛异常：自定义元素 `connectedCallback` 里抛错会破坏整页，应走 `fail()`（`:158-175`）→ `onError`，新增 `EmbedError.code: "config"`（`:77`）。判断逻辑写成纯函数（输入两个 URL，输出布尔）以便用表驱动测试覆盖上表每一行。比较时机放在 `buildEmbedUrl` 之前，同时让 `buildEmbedUrl` 的导出（`:115`）不受影响。

---

## 7. 本仓库工作流用到的第三方 action

`.github/workflows/ci.yml:18,19`、`.github/workflows/release.yml:15,16` 共 4 处 `uses`，涉及 2 个 action（均为 GitHub 官方 `actions/*`）。tag 与 SHA 取自 GitHub API（`repos/<owner>/<repo>/tags`，返回的是 tag 指向的提交 SHA；调查日 2026-12-21）。

| uses（现状） | 位置 | 当前最新 release | 对应提交 SHA | 固定写法建议 |
| --- | --- | --- | --- | --- |
| `actions/checkout@v7` | `ci.yml:18`、`release.yml:15` | `v7.0.1`（浮动 tag `v7` 指向同一提交） | `3d3c42e5aac5ba805825da76410c181273ba90b1` | `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` |
| `actions/setup-node@v7` | `ci.yml:19`、`release.yml:16` | `v7.2.0`（`v7` 指向同一提交） | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0` |

补充：
- 没有其他第三方 action；`gh release create` 是 `run` 步骤里的 CLI（`release.yml:31`），不是 `uses`。
- 现状 `uses` 都是浮动主版本 tag，可被移动。1.2.0 切换时一并固定到上表 SHA，注释保留 tag 名；以后用 Dependabot 的 `github-actions` 生态更新这些固定值。
- 发布流程（`release.yml:27-29`）目前用 `npm publish --provenance` + 仓库 secret `NPM_TOKEN`；改为 npm 可信发布（OIDC）后，应删除 `NODE_AUTH_TOKEN`，保留 `id-token: write`（`:9`），并在 npm 包设置里登记本仓库与工作流文件名。该改动属于后续批次，本批只读。
- 许可证改 MIT 涉及：`package.json:17`、`LICENSE:1`、`README.md:255`，以及 web 副本 `web:packages/embed/package.json:6`（ISC）。
