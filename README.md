# @animark-org/embed

Put interactive [Animark](https://www.animark.org) diagrams in any page: docs sites, blogs, wikis and apps. Readers can pan, zoom, play the animation, run a **Chaos Sim** failure drill and follow `@link` drill-downs.

The package contains no rendering engine. It creates a lazy-loaded, sandboxed iframe of `https://www.animark.org/embed` and talks to it with `postMessage`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/animark-org/embed/main/assets/readme/hero-dark.png">
  <img alt="Entity-relationship diagram of a small online shop" src="https://raw.githubusercontent.com/animark-org/embed/main/assets/readme/hero-light.png">
</picture>

*A still image ([source](assets/readme/hero.animark), fictional example). An embedded diagram can be panned and zoomed.*

## Install

```bash
npm install @animark-org/embed
```

`react`, `react-dom` and `vue` are optional peer dependencies: you only need them for the matching subpath. The package ships ESM, CommonJS, TypeScript types and a script-tag bundle.

| Import | Contents |
| --- | --- |
| `@animark-org/embed` | `createAnimarkEmbed()` and the `<animark-diagram>` element (registered on import) |
| `@animark-org/embed/react` | `<AnimarkDiagram />` for React 18+ |
| `@animark-org/embed/vue` | `AnimarkDiagram` for Vue 3.3+ |
| `@animark-org/embed/remark` | remark and markdown-it plugins for `animark` code blocks |

## Plain HTML

```html
<script src="https://unpkg.com/@animark-org/embed/dist/animark-embed.global.js"></script>

<!-- Inline DSL -->
<animark-diagram
  theme="auto"
  dsl="flowchart
node gw : API Gateway
node db : Database
gw -> db"></animark-diagram>

<!-- Built-in template, with the failure drill already on -->
<animark-diagram template="chaos-primary-database-outage" chaos></animark-diagram>

<!-- A diagram you shared publicly (the last part of its /v/... link) -->
<animark-diagram share="YOUR_SHARE_SLUG" height="420"></animark-diagram>
```

Or from JavaScript:

```js
import { createAnimarkEmbed } from "@animark-org/embed";

const embed = createAnimarkEmbed(document.querySelector("#diagram"), { dsl: "flowchart\nnode a : A\nnode b : B\na -> b" });

embed.setDsl("sequence\nalice -> bob: hello");
embed.setTheme("dark");
embed.setChaosMode(true);
embed.destroy();
```

`setDsl` on a `share` or `template` frame reloads it as an inline frame.

### Configuration

| Attribute | Option | Meaning |
| --- | --- | --- |
| `share` | `share` | Slug of a publicly shared diagram (loads `/embed?share=<slug>`) |
| `template` | `template` | Slug of a built-in template |
| `dsl` | `dsl` | Inline DSL (used when neither `share` nor `template` is set) |
| `theme` | `theme` | `light`, `dark` or `auto` (follows the reader's system) |
| `locale` | `locale` | `en` or `zh-CN`: language of the frame's own text and canvas. Omit it to let the frame decide. Sent as the `locale` URL parameter and in `animark:init`; changing it reloads the frame. Needs an `/embed` build that reads `locale` (older frames ignore it); other values are dropped |
| `height` | `height` | Fixed height. Omit it to auto-resize: the frame follows the diagram's height |
| `chaos` | `chaos` | Start with Chaos Sim on. Inline DSL of a type without Chaos Sim (anything but the 16 graph types and `sequence`) ignores it |
| `controls="false"` | `controls: false` | Hide the interactive canvas controls |
| `autoplay="false"` | `autoPlay: false` | Show the finished diagram without animating in |
| `base-url` | `baseUrl` | Another Animark deployment (`http` or `https`). Default `https://www.animark.org`. Must not have the same origin as your page, see [Security](#security-and-privacy) |
| | `lazy` | Default `true`: load when the diagram approaches the viewport |
| | `title`, `onReady`, `onResize`, `onError` | iframe name and callbacks |

### Events

| Where | Event | When |
| --- | --- | --- |
| option / React prop | `onReady()` | The frame has started and received its settings |
| option / React prop | `onResize(height)` | The diagram reported a new height (also with a fixed `height`) |
| `<animark-diagram>` | `animark:resize` DOM event, `detail.height` | Same, bubbles |
| option / React prop | `onError({ code, status?, message })` | `code` is `timeout`, `network`, `frame` (the frame reported `status` 404, 429 or 503), `same-origin` or `config` (a refused `baseUrl`, no iframe is created). A message is also shown in place of the diagram |
| `<animark-diagram>` | `animark:error` DOM event, `detail` = the error | Same, bubbles |
| Vue component | `@ready`, `@resize`, `@error` | Same |

### Diagram types

`DIAGRAM_TYPES`, the `DiagramType` union and the `@pin` / Chaos Sim lists (`PIN_SUPPORTED_TYPES`, `CHAOS_SUPPORTED_TYPES`, ...) are generated from Animark's `diagrams-manifest.json`; `detectDiagramType(dsl)` and `supportsChaos(type)` use them.

## React

```tsx
import { AnimarkDiagram } from "@animark-org/embed/react";

export function Architecture({ dsl }: { dsl: string }) {
  return <AnimarkDiagram dsl={dsl} theme="auto" />;
}
```

The package can be imported on the server (Next.js, Remix, Astro): nothing touches `window` until a diagram is created in the browser. In Next.js, `AnimarkDiagram` is already marked `"use client"`.

## Vue 3

```vue
<script setup>
import { AnimarkDiagram } from "@animark-org/embed/vue";
</script>

<template>
  <AnimarkDiagram template="chaos-primary-database-outage" theme="auto" />
</template>
```

## Markdown code blocks

Write a fenced block with the language `animark`:

````md
```animark
flowchart
node a : Start
node b : End
a -> b
```
````

The plugins turn it into an `<animark-diagram>` element. The page must also load the element on the client.

### Docusaurus

```js
// docusaurus.config.js
import { remarkAnimarkEmbed } from "@animark-org/embed/remark";

export default {
  presets: [["classic", { docs: { remarkPlugins: [remarkAnimarkEmbed] }, blog: { remarkPlugins: [remarkAnimarkEmbed] } }]],
  clientModules: ["@animark-org/embed"],
};
```

### Nextra

```js
// next.config.mjs
import nextra from "nextra";
import { remarkAnimarkEmbed } from "@animark-org/embed/remark";

const withNextra = nextra({ mdxOptions: { remarkPlugins: [remarkAnimarkEmbed] } });
export default withNextra({});
```

Load the element once from a client component used by your layout:

```tsx
"use client";
import "@animark-org/embed";

export function AnimarkElement() {
  return null;
}
```

### VitePress

VitePress renders Markdown with markdown-it, not remark, so use the markdown-it plugin:

```ts
// .vitepress/config.ts
import { markdownItAnimarkEmbed } from "@animark-org/embed/remark";

export default {
  markdown: { config: (md) => markdownItAnimarkEmbed(md) },
  vue: { template: { compilerOptions: { isCustomElement: (tag) => tag === "animark-diagram" } } },
};
```

```ts
// .vitepress/theme/index.ts
import DefaultTheme from "vitepress/theme";

export default {
  extends: DefaultTheme,
  enhanceApp() {
    if (typeof window !== "undefined") import("@animark-org/embed");
  },
};
```

### Other remark pipelines

The default output is an MDX element. For a plain `remark` → `rehype` pipeline, emit HTML instead and allow raw HTML:

```js
unified().use(remarkParse).use(remarkAnimarkEmbed, { format: "html" }).use(remarkRehype, { allowDangerousHtml: true });
```

Plugin options: `format` (`"mdx"` or `"html"`), `theme`, `locale`, `height`, `baseUrl`.

## Without JavaScript from this package

A public share link can be embedded with a plain iframe:

```html
<iframe src="https://www.animark.org/embed?share=YOUR_SHARE_SLUG" width="800" height="500" style="border:0" loading="lazy" title="Architecture"></iframe>
```

`/embed?template=<slug>` works the same way. Tools that support [oEmbed](https://oembed.com) can paste a `https://www.animark.org/v/<slug>` or `/templates/<slug>` link directly; the endpoint is `https://www.animark.org/api/oembed?url=...&format=json`.

### Frame messages

For a hand-written integration, load `/embed?mode=inline&embedId=my-id` (URL parameters are lower case: `autoplay`, `controls`, `chaos`, `theme`, `locale`; the `animark:init` field is `autoPlay`) and exchange messages that carry `source: "animark"` and the same `embedId`:

| Direction | `type` | Fields |
| --- | --- | --- |
| frame → page | `animark:ready` | |
| page → frame | `animark:init` | `dsl`, `theme`, `locale`, `chaos`, `controls`, `autoPlay` |
| page → frame | `animark:set-dsl` / `animark:set-theme` / `animark:set-chaos` | `dsl` / `theme` / `enabled` |
| frame → page | `animark:resize` | `height` |
| frame → page | `animark:error` | `status` (the hosted `/embed` sends 404, 429 or 503; no `message`), `message` (optional, reserved) |

```js
window.addEventListener("message", (event) => {
  if (event.source !== iframe.contentWindow || event.data?.source !== "animark") return;
  if (event.data.type === "animark:ready") {
    iframe.contentWindow.postMessage({ source: "animark", type: "animark:init", embedId: "my-id", dsl }, "https://www.animark.org");
  }
  if (event.data.type === "animark:resize") iframe.style.height = `${event.data.height}px`;
});
```

## Security and privacy

- **What is contacted.** By default the iframe loads from `https://www.animark.org/embed` (`?share=<slug>`, `?template=<slug>` or `?mode=inline`). Loading it is an ordinary web request, so that server sees the reader's IP address and, through `referrerpolicy="strict-origin-when-cross-origin"`, your page's origin. By default nothing is requested until the diagram approaches the viewport.
- **Self-hosting.** Set `baseUrl` (attribute `base-url`) to your own Animark deployment and the SDK talks only to that origin.
- **Inline DSL** is handed from your page to the iframe with `postMessage` in the browser. This package does not put it in the URL or upload it.
- **Shared diagrams.** `share` only loads diagrams that their owner has made public.
- **Message checks.** The SDK accepts messages only from its own iframe, from the `baseUrl` origin and with its instance id, and posts only to that origin.
- **Sandbox.** The iframe is created with `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"`. Do not point `baseUrl` at a server you do not trust.
- **Same origin is refused.** `allow-same-origin` on a frame that shares your page's origin lets the frame remove its own sandbox. When `baseUrl` (relative values resolved against your page) has the same origin as your page (same scheme, host and port), no iframe is created: `onError` receives `{ code: "same-origin", message }` and the message is shown in place of the diagram. Fix it by using another origin: a different host or port (in local development run Animark on a different port than your dev server). Other hosts, subdomains and other ports are allowed; so is a page with an opaque origin (`file:`, sandboxed). A `baseUrl` with a username or password is refused too (`code: "config"`). Note that a page served from `https://www.animark.org` itself cannot use the default `baseUrl`. The SDK can only check the URL it builds: a server that redirects to your origin is not detected.
- **Content Security Policy.** If your site sends one, allow the Animark origin in `frame-src`.

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run check-catalog   # needs ../animark-web (or ANIMARK_WEB_DIR)
npm run check-catalog-live   # compares with list_diagram_types on https://www.animark.org/api/mcp (network; release workflow only)
```

After the diagram catalog changes in animark-web, run `npm run sync-catalog` and commit `src/catalog.generated.ts`.

To release, update `CHANGELOG.md` and the version in `package.json`, then push a matching `v*` tag. See [docs/RELEASE.md](docs/RELEASE.md).

## License

[MIT](LICENSE)
