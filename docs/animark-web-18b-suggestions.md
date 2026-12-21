# Suggestions for animark-web (cleanup PR)

Source: `docs/ALIGN_AUDIT.md` section 4 (animark-web `origin/main` = `fa425a3`). Nothing here has been applied to animark-web. Paths are relative to animark-web. Merge the `locale` rows only after `@animark-org/embed` 1.2.0 is on npm.

Main file: `src/features/docs/data/pages/embed.ts`.

## 1. Configuration table (`:104-118`)

- Add rows for `lazy`, `title` and the JS-only options, plus a column mapping attribute ↔ JS option (README "Configuration").
- `chaos` (`:113`): add "Inline DSL of a type without Chaos Sim ignores it".
- `base-url` (`:116`): "`http` or `https`, default `https://www.animark.org`, must not have the same origin as your page".
- `height`: add that `onResize` still fires with a fixed height.
- New row `locale` (after 1.2.0): `en` or `zh-CN`; changing it reloads the frame.

## 2. Add the missing sections

- **Events** (whole table missing): `onReady`, `onResize`, `onError`; DOM events `animark:resize` / `animark:error`; Vue `@ready` / `@resize` / `@error`; error object `{ code, status?, message }`. Codes: `timeout`, `network`, `frame` (status 404, 429, 503), `same-origin`, `config`. Do **not** list 401 / 402 / 403: the frame never sends them.
- **JavaScript API**: `createAnimarkEmbed`, `setDsl`, `setTheme`, `setChaosMode`, `destroy`; `setDsl` on a share/template frame reloads it as inline (README `:44-55`).
- **Diagram types helpers**: `DIAGRAM_TYPES`, `detectDiagramType`, `supportsChaos`.
- **Frame message protocol** (README "Frame messages"): message table including `locale` in `animark:init`, and the note that URL parameters are lower case (`autoplay`) while the message field is `autoPlay`.
- **Security and privacy** (page has none): what is contacted, self-hosting, inline DSL stays out of the URL, shared diagrams are public only, message checks, sandbox, **same-origin `baseUrl` is refused**, CSP `frame-src`. Copy from README "Security and privacy".

## 3. Examples

| Where | Change |
| --- | --- |
| Web Component (`:7-18`) | Add the three HTML comments from the README example |
| React (`:20-24`) | Add: can be imported on the server, already marked `"use client"` |
| Markdown (`:34`) | Add: the page must also load the element on the client |
| Docusaurus (`:36-42`) | Add `blog: { remarkPlugins: [remarkAnimarkEmbed] }` |
| Nextra (`:44-57`) | Split `next.config.mjs` and `app/animark-element.tsx`; say to load the element once from a client component used by the layout |
| VitePress (`:59-75`) | Add the one-line reason for markdown-it |
| Other remark pipelines | New block: `format: "html"` and plugin options `format`, `theme`, `locale`, `height`, `baseUrl` |
| Plain iframe (`:77-78`) | Unify with README (`?share=`), and decide whether to add `sandbox`; oEmbed output already has one (`src/lib/embed/oembed.ts:43`) |
| oEmbed (`:89-95`) | Keep (more complete than the README) |

## 4. Wording

- Chinese title (`:82`): `文档站嵌入` → `嵌入图表` (matches "Embed diagrams").
- After 1.2.0: replace the "do not use your own origin" wording with "the SDK refuses to load a same-origin `baseUrl`".

## 5. Outside the docs page (from audit sections 3 and 5)

- `/embed` needs `locale` (small PR, audit §3), shipped **before** SDK 1.2.0 is announced.
- `packages/embed` copy: only `src/protocol.ts` is used (by `src/lib/embed/params.ts` and `EmbedDiagramViewer.tsx`). Add `locale` there too, then delete the rest or switch to the published package, and update `docs/integrations.json` (`:77`) and the ISC license mention.
