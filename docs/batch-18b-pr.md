# Batch 18b: embed alignment (1.2.0)

Implements the decisions in `docs/ALIGN_AUDIT.md`. Not published, not tagged; releasing is described in `docs/RELEASE.md`.

## Needs animark-web first

**`locale` needs animark-web to merge `/embed` locale support first** (audit section 3: URL parameter, `animark:init` field, both copies of `protocol.ts`). Today `/embed` ignores both, so this SDK side is safe against old frames (the value is dropped) but has no visible effect until that small animark-web PR lands. That PR is not started; it waits for authorisation. Publish order: animark-web `/embed` change, then SDK 1.2.0.

## Changes

- **Same-origin refusal** (audit §6): if the resolved `baseUrl` origin equals `window.location.origin`, no iframe is created, `onError({ code: "same-origin", message })` fires, and the message (why, and how to fix it) is shown in place. Pure function `baseUrlProblem()`; works for `<animark-diagram>`, React and Vue. Also refuses credentials in `baseUrl` (`code: "config"`, audit's additional rule). README Security changed from "do not do this" to "is refused".
- **locale** (`en` | `zh-CN`): option, `locale` attribute, React / Vue prop, remark option, README table. Sent as URL parameter and in `animark:init`; omitted when unset. Changing it reloads the frame. No `set-locale` message (not needed, and not in `/embed`).
- **Protocol alignment** (audit §1.4): removed the 401 / 402 / 403 texts and README claims (the frame never sends them); added 503; documented `autoplay` vs `autoPlay`; README frame table updated.
- **`npm run check-catalog-live`**: compares `catalog.generated.ts` with `list_diagram_types` on `https://www.animark.org/api/mcp` (exit 0 / 1 differs / 2 endpoint unusable). Runs only in `release.yml`'s `verify` job, not in `ci.yml`.
- **Release workflow**: npm trusted publishing (`npm publish --provenance`, `id-token: write` only on the publish job, no `NPM_TOKEN`); `verify` job first, then `publish` in Environment `release`. `registry-url` is deliberately not set on `setup-node` (it injects a `NODE_AUTH_TOKEN` placeholder that can get in the way of OIDC); a step checks npm >= 11.5.1 and that no token variable is set. `actions/checkout` and `actions/setup-node` pinned to SHAs in both workflows, tag in a trailing comment.
- **docs/RELEASE.md**, **docs/animark-web-18b-suggestions.md** (not applied to animark-web).
- **License MIT** (`LICENSE`, `package.json`, README). **Version 1.2.0**, CHANGELOG written.

## Behaviour changes to call out

- A same-origin `baseUrl` used to load; now it is refused. This includes a page served from `https://www.animark.org` using the default `baseUrl`.
- Error texts for 401 / 402 / 403 are gone (generic text instead).
- License ISC to MIT.

## Verification

- `npm run typecheck`, `npm test` (83 tests, 12 files), `npm run build`, `npm pack --dry-run` (25 files, 1.2.0): pass.
- `actionlint` 1.7.12 on `ci.yml` and `release.yml`: no findings (shellcheck was not available locally, so the `run:` scripts were not shellchecked).
- `check-catalog-live` against the real endpoint: in sync (40 types); also exits 1 on a modified catalog and 2 on an unreachable endpoint.
- Not verified: the OIDC publish itself (needs the npm Trusted Publisher and the `release` environment from `docs/RELEASE.md`) and the `locale` effect in a real frame.

## Setup you must do before tagging

See `docs/RELEASE.md`: Trusted Publisher on npmjs.com, Environment `release` with required reviewers and tag rule `v*`, then remove the `NPM_TOKEN` secret.
