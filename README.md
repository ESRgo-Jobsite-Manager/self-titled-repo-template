# __PROJECT_TITLE__

[![CI](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/ci.yml/badge.svg)](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/deploy-pages.yml)
[![Security](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/security.yml/badge.svg)](https://github.com/__OWNER__/__PROJECT_SLUG__/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Self-titled organization hub and interactive **GitHub Pages** frontend wired for **NVIDIA Nemotron**—built on traditional, long-lived web primitives (HTML5, modern CSS, Vanilla ES Modules, Vite 6, `node:test`) with full repository governance and a decoupled API gateway that works **in-repo** or extracted to a **separate API repository / organization**.

- **Repository:** `https://github.com/__OWNER__/__PROJECT_SLUG__`
- **GitHub Pages:** `https://__OWNER__.github.io/__PROJECT_SLUG__/`

---

## Architecture at a Glance

```text
┌─────────────────────────────────────┐
│  GitHub Pages (Static dist/)        │   Zero secrets in bundle
│  Vite 6 + Vanilla ES Modules        │   Demo Mode works offline out of the box
│  src/api/nemotronClient.js (SSE)    │   Configured via VITE_API_BASE_URL
└──────────────────┬──────────────────┘
                   │ HTTPS + CORS allowlist
                   ▼
┌─────────────────────────────────────┐
│  Decoupled Nemotron API Gateway     │   Holds NVIDIA_API_KEY server-side
│  • Option 1: api-proxy/ (CF Worker) │   Validates payloads & token caps
│  • Option 2: Separate API Repo/Org  │   Streams SSE to GitHub Pages
└──────────────────┬──────────────────┘
                   │ Bearer NVIDIA_API_KEY
                   ▼
┌─────────────────────────────────────┐
│  NVIDIA NIM / Nemotron Upstream     │   integrate.api.nvidia.com/v1
│  (or self-hosted OpenAI-compatible) │   llama-3.3-nemotron-super-49b-v1.5
└─────────────────────────────────────┘
```

## Quick Start

```bash
# 1. Hydrate placeholders (auto-detects owner/repo from git origin)
bash scripts/init-template.sh

# 2. Install dev tooling (Vite only — zero runtime bloat)
npm install

# 3. Verify syntax, unit tests, and production bundle
npm run check:syntax
npm test
npm run build

# 4. Run locally (Demo Mode works immediately; add .env + proxy:dev for live Nemotron)
npm run dev
```

## Connecting Live NVIDIA Nemotron Calls

GitHub Pages serves static files, so `NVIDIA_API_KEY` must **never** be committed or placed in `VITE_*` variables. Choose either topology:

1. **Deploy bundled `api-proxy/` (Cloudflare Worker):**
   ```bash
   cd api-proxy
   npx wrangler secret put NVIDIA_API_KEY
   npx wrangler deploy
   ```
2. **Host a dedicated API in a separate repository or organization:**
   Extract `api-proxy/` with `git subtree split --prefix=api-proxy -b nemotron-api-split`, push it to your API org/repo, and add `https://__OWNER__.github.io` to `ALLOWED_ORIGINS`.

Then configure GitHub Pages to point at your gateway:
- Repository **Settings → Secrets and variables → Actions → Variables**
- Set `VITE_API_BASE_URL` = `https://<your-gateway-host>`
- Optionally set `VITE_NEMOTRON_MODEL` = `nvidia/llama-3.3-nemotron-super-49b-v1.5`
- Trigger **Actions → Deploy GitHub Pages**.

See [api-proxy/README.md](api-proxy/README.md) and [ARCHITECTURE.md](ARCHITECTURE.md) for full details.

## Repository Layout

| Path | Responsibility |
| :--- | :--- |
| `index.html`, `src/` | Traditional zero-framework Vite frontend + SSE Nemotron client |
| `src/core/` | Pure DOM-free configuration and session state (unit tested) |
| `src/api/nemotronClient.js` | Streaming `/v1/chat/completions`, `/health`, and offline Demo Mode |
| `api-proxy/` | Standalone Cloudflare Worker + local Node dev proxy (splittable to its own repo/org) |
| `tests/` | `node:test` unit suites covering core state, SSE client, and Worker proxy |
| `.github/` | CI matrix, Pages deploy, CodeQL, branch guard, release packaging, rulesets, Dependabot |
| `scripts/init-template.sh` | One-command template placeholder hydrator for self-titled repos |

## Documentation

- [TEMPLATE_SETUP.md](TEMPLATE_SETUP.md) — First-run checklist after creating a repo from this template
- [ARCHITECTURE.md](ARCHITECTURE.md) — System boundaries, dataflow, and separate-org API topology
- [DESIGN.md](DESIGN.md) — UI principles, accessibility, and styling tokens
- [SECURITY.md](SECURITY.md) — Secret handling and vulnerability reporting
- [CONTRIBUTING.md](CONTRIBUTING.md) — Branch, PR, and commit conventions
- [CHANGELOG.md](CHANGELOG.md) — Release history
