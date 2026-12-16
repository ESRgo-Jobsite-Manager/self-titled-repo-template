# Architecture — __PROJECT_TITLE__

## 1. Design Philosophy

This repository pairs **traditional, long-lived engineering** with **modern GitHub automation**:
- **Zero runtime frontend dependencies:** Pure HTML5, CSS custom properties, and native ES modules bundled cleanly by Vite 6 with `base: './'`.
- **Strict module boundaries:** Pure domain logic in `src/core/` has zero DOM access so every invariant runs directly under Node's built-in `node:test`.
- **Hard security boundary for AI keys:** GitHub Pages is public static hosting. Credentials live exclusively behind an API gateway (`api-proxy/` or a dedicated separate API repository/organization).

## 2. Frontend Layers (`src/`)

1. **`src/core/config.js`** — Resolves endpoint URL, model ID, and streaming toggle with deterministic precedence (`URL query > saved localStorage > build-time VITE_* env > defaults`). Rejects non-HTTP(S) schemes.
2. **`src/core/session.js`** — Immutable conversation transcript state, OpenAI-compatible message builder, and versioned JSON export (`self-titled-hub.transcript.v1`).
3. **`src/api/nemotronClient.js`** — OpenAI-compatible client speaking `POST /v1/chat/completions` (SSE streaming + buffered JSON) and `GET /health`. Falls back automatically to offline Demo Mode when no gateway URL is configured.
4. **`src/app/controller.js`** — Binds DOM controls, abortable streaming, theme toggling, diagnostics, and quick-action prompts.

## 3. Decoupled Nemotron API Gateway (`api-proxy/`)

`api-proxy/src/worker.js` implements a standard Web Fetch handler (`handleRequest(request, env)`):
- Enforces CORS allowlist (`ALLOWED_ORIGINS`) and rejects unauthorized browser origins (`403`).
- Validates message arrays, caps `max_tokens` (`MAX_TOKENS_CAP`), and supports an optional model allowlist (`ALLOWED_MODELS`).
- Injects `Authorization: Bearer ${env.NVIDIA_API_KEY}` strictly server-side before forwarding to `UPSTREAM_BASE_URL` (default `https://integrate.api.nvidia.com/v1`).
- Streams SSE chunks straight back to the browser without buffering.

### Running as a Separate Build or Organization

Because the frontend communicates purely over HTTPS JSON/SSE to `VITE_API_BASE_URL`, you can host the API gateway:
- **In this repo** (deploy `api-proxy/` via Wrangler),
- **In a separate repository** under `__OWNER__`, OR
- **In a dedicated API organization** shared across multiple self-titled hubs (list each hub's `https://<org>.github.io` in `ALLOWED_ORIGINS`).

## 4. Automation & Guardrails (`.github/`)

- **`ci.yml`:** Node 20/22 matrix syntax check, `node:test` suite, Vite production build, bundle size summary, and automated scan blocking `nvapi-` leaks in `dist/` or tracked files.
- **`deploy-pages.yml`:** Injects only public repository variables (`vars.VITE_API_BASE_URL`, `vars.VITE_NEMOTRON_MODEL`) into Vite and deploys `dist/` to GitHub Pages.
- **`branch-guard.yml`:** Blocks tracked `.env` / key files, validates `CODEOWNERS` and ruleset JSON, and checks PR commit hygiene.
- **`security.yml`:** Scheduled and push-triggered `npm audit` + CodeQL JavaScript/TypeScript analysis.
- **`release.yml`:** Packages offline web and API proxy `.tar.gz` bundles with `SHA256SUMS.txt` on `v*.*.*` tags.
