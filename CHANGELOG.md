# Changelog

## 1.1.0

- Diagram catalog (`DIAGRAM_TYPES`, `DiagramType`, `@pin` and Chaos Sim lists) generated from `diagrams-manifest.json` by `npm run sync-catalog`; Chaos Sim is only enabled for types that support it
- `onError` callback, `animark:error` frame message and an in-place fallback message for timeouts, network failures and 401 / 402 / 403 / 404 / 429 responses
- Height updates below 2px are ignored to avoid resize feedback loops

## 1.0.0

First public release of the standalone package.

- `createAnimarkEmbed()` and the `<animark-diagram>` web component: sandboxed, lazy-loaded iframe of the Animark `/embed` page
- `postMessage` bridge for inline DSL, theme (`light` / `dark` / `auto`), Chaos Sim and automatic height
- React (`/react`) and Vue 3 (`/vue`) components
- remark and markdown-it plugins (`/remark`) for `animark` code blocks
- ESM, CommonJS, TypeScript declarations and a script-tag bundle
