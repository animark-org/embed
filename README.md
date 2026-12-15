# @animark-org/embed

Put interactive [Animark](https://www.animark.org) diagrams in any page: docs sites, blogs, wikis and apps. Readers can pan, zoom, play the animation, run a **Chaos Sim** failure drill and follow `@link` drill-downs.

The package contains no rendering engine. It creates a lazy-loaded, sandboxed iframe of `https://www.animark.org/embed` and talks to it with `postMessage`.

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
| `height` | `height` | Fixed height. Omit it to auto-resize: the frame follows the diagram's height |
| `chaos` | `chaos` | Start with Chaos Sim on. Inline DSL of a type without Chaos Sim (anything but the 16 graph types and `sequence`) ignores it |
| `controls="false"` | `controls: false` | Hide the interactive canvas controls |
| `autoplay="false"` | `autoPlay: false` | Show the finished diagram without animating in |
| `base-url` | `baseUrl` | Another Animark deployment (`http` or `https`). Default `https://www.animark.org` |
| | `lazy` | Default `true`: load when the diagram approaches the viewport |
| | `title`, `onReady`, `onResize`, `onError` | iframe name and callbacks |

### Events

| Where | Event | When |
| --- | --- | --- |
| option / React prop | `onReady()` | The frame has started and received its settings |
| option / React prop | `onResize(height)` | The diagram reported a new height (also with a fixed `height`) |
| `<animark-diagram>` | `animark:resize` DOM event, `detail.height` | Same, bubbles |
| option / React prop | `onError({ code, status?, message })` | Load timeout, network failure or an error reported by the frame (401 / 402 / 403 / 404 / 429). A message is also shown in place of the diagram |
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

Plugin options: `format` (`"mdx"` or `"html"`), `theme`, `height`, `baseUrl`.

## Without JavaScript from this package

A public share link can be embedded with a plain iframe:

```html
<iframe src="https://www.animark.org/embed?share=YOUR_SHARE_SLUG" width="800" height="500" style="border:0" loading="lazy" title="Architecture"></iframe>
```

`/embed?template=<slug>` works the same way. Tools that support [oEmbed](https://oembed.com) can paste a `https://www.animark.org/v/<slug>` or `/templates/<slug>` link directly; the endpoint is `https://www.animark.org/api/oembed?url=...&format=json`.

### Frame messages

For a hand-written integration, load `/embed?mode=inline&embedId=my-id` and exchange messages that carry `source: "animark"` and the same `embedId`:

| Direction | `type` | Fields |
| --- | --- | --- |
| frame → page | `animark:ready` | |
| page → frame | `animark:init` | `dsl`, `theme`, `chaos`, `controls`, `autoPlay` |
| page → frame | `animark:set-dsl` / `animark:set-theme` / `animark:set-chaos` | `dsl` / `theme` / `enabled` |
| frame → page | `animark:resize` | `height` |
| frame → page | `animark:error` | `status` (optional), `message` (optional) |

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
- **Sandbox.** The iframe is created with `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"`. Do not point `baseUrl` at a server you do not trust, or at your page's own origin.
- **Content Security Policy.** If your site sends one, allow the Animark origin in `frame-src`.

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run check-catalog   # needs ../animark-web (or ANIMARK_WEB_DIR)
```

After the diagram catalog changes in animark-web, run `npm run sync-catalog` and commit `src/catalog.generated.ts`.

To release, update `CHANGELOG.md` and the version in `package.json`, then push a matching `v*` tag.

## License

ISC
