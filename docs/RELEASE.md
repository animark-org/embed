# Releasing @animark-org/embed

Releases are published by `.github/workflows/release.yml` when a `v*` tag is pushed. It uses npm trusted publishing (GitHub OIDC): there is no `NPM_TOKEN`. The publish job runs in the GitHub Environment `release`, which needs a human approval.

Flow: tag pushed → job `verify` (tag matches `package.json`, typecheck, tests, build, `npm pack --dry-run`, `npm run check-catalog-live`) → **approval** → job `publish` (`npm publish --provenance`, then the GitHub Release).

The publish job uses Node 24 (22.14 or newer is required) and npm 11.5.1 or newer, and both are checked in the job. `setup-node` is given `registry-url: 'https://registry.npmjs.org'` (npm needs it for the OIDC exchange) and `package-manager-cache: false`. `setup-node` then exports a placeholder `NODE_AUTH_TOKEN`; that is allowed. The job fails if a real `NODE_AUTH_TOKEN` or `NPM_TOKEN` is present, or if the workflow references the `NPM_TOKEN` secret. `package.json` `repository.url` must be `git+https://github.com/animark-org/embed.git` (same case as the repository) or provenance and trusted publishing are rejected.

## One-time setup

### 1. Trusted Publisher on npmjs.com

Package `@animark-org/embed` → **Settings** → **Trusted Publisher** → **GitHub Actions**, and enter:

| Field | Value |
| --- | --- |
| Organization or user | `animark-org` |
| Repository | `embed` |
| Workflow filename | `release.yml` (file name only, with the extension, no path) |
| Environment name | `release` |

Save. The values are case-sensitive and must match the repository exactly. Entering the environment name makes npm accept tokens from that environment only.

Then, under the package's **Publishing access**, choose "Require two-factor authentication and disallow tokens" so old tokens cannot publish either. After the first successful trusted release, delete the `NPM_TOKEN` repository secret and revoke that token on npmjs.com.

### 2. GitHub Environment `release`

Repository → **Settings** → **Environments** → **New environment** → name `release` (exactly).

1. **Required reviewers**: tick it and add yourself (and anyone else who may approve a release). If "Prevent self-review" is on and you are the only reviewer, nobody can approve: leave it off, or add a second reviewer.
2. **Deployment branches and tags**: choose "Selected branches and tags" → **Add deployment branch or tag rule** → type **Tag**, pattern `v*`.
3. Do not add secrets to this environment. Publishing needs none.

## Releasing 1.2.0

On `main`, after the 18b PR is merged, with `package.json` at `1.2.0` and `CHANGELOG.md` containing `## 1.2.0`:

```bash
git checkout main && git pull --ff-only
git status                      # must be clean
npm ci && npm run typecheck && npm test && npm run build && npm pack --dry-run
git tag -a v1.2.0 -m "v1.2.0"
git push origin v1.2.0
```

Then open the run under **Actions** → **Release**. When `verify` is green, the `publish` job waits: click **Review deployments**, tick `release`, **Approve and deploy**.

If `check-catalog-live` fails, the catalog is out of date with the live site: run `npm run sync-catalog` against a current animark-web checkout, commit, move the tag (`git tag -d v1.2.0; git push origin :refs/tags/v1.2.0`, then tag again) before anything was published.

## After publishing: checklist

- [ ] The run is green and the GitHub Release `v1.2.0` exists.
- [ ] `npm view @animark-org/embed version` prints `1.2.0`; `npm view @animark-org/embed license` prints `MIT`.
- [ ] The package page on npmjs.com shows version 1.2.0 and the MIT license, and a **Provenance** section ("Built and signed on GitHub Actions") linking to the commit, `release.yml` and the run.
- [ ] `npm audit signatures` in a scratch project that installed the package reports a verified registry signature and provenance attestation.
- [ ] The package page's files list contains `dist`, `README.md`, `CHANGELOG.md`, `LICENSE` and nothing else.
- [ ] `https://unpkg.com/@animark-org/embed@1.2.0/dist/animark-embed.global.js` loads; a test page with `<animark-diagram locale="zh-CN">` creates the iframe (the language only changes once `/embed` reads `locale`).
- [ ] No `NPM_TOKEN` secret remains in the repository.
- [ ] Tell the animark-web owners: the `locale` support in `/embed` and the docs changes in `docs/animark-web-18b-suggestions.md` can go ahead.
