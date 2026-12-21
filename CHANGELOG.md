# Changelog

## 1.2.0

### Added

- `locale` option, `locale` attribute (`<animark-diagram>`), React / Vue prop and remark plugin option: `en` or `zh-CN`. Sent as the `locale` URL parameter and in `animark:init`; not sent when unset. It takes effect once the hosted `/embed` page reads `locale`; older frames ignore it
- `EmbedLocale` type, `isEmbedLocale()` and the `locale` field of `animark:init` in the protocol
- `EmbedError.code` values `"same-origin"` and `"config"`, and `baseUrlProblem()` (the pure check behind them)
- `npm run check-catalog-live`: compares the catalog with `list_diagram_types` on the live MCP endpoint (release workflow only)

### Changed

- **Behaviour change:** a `baseUrl` whose origin equals the host page's origin (relative values included) is now refused: no iframe is created, `onError({ code: "same-origin", message })` is called and the explanation is shown in place. Before, it loaded with a sandbox that the frame could remove. Pages on `https://www.animark.org` can no longer use the default `baseUrl`; self-hosted setups on the same origin must move Animark to another host or port
- A `baseUrl` with a username or password is refused with `code: "config"`
- Frame error texts now match what `/embed` sends (404, 429, 503); 401 / 402 / 403 are no longer special-cased because the frame never sends them (they get the generic text)
- **License is now MIT** (was ISC)
- Releases use npm trusted publishing (OIDC) with provenance from a protected `release` environment; GitHub Actions are pinned to commit SHAs

### Security

- Same-origin `baseUrl` rejection closes the sandbox escape described above (`allow-same-origin` stays, it is required by the frame)
- No long-lived npm token is used for publishing any more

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
