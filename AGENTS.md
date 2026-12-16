# Operator & AI Agent Guide (`AGENTS.md`)

## Architecture Rules
- Keep `src/core/` pure and DOM-free so `npm test` (`node --test tests/*.test.js`) runs without a browser.
- Keep `src/api/nemotronClient.js` strictly secret-free. It speaks OpenAI-compatible HTTP/SSE to `VITE_API_BASE_URL` or falls back to Demo Mode.
- Keep `api-proxy/` decoupled from Vite so it can be deployed as a Cloudflare Worker right here OR extracted via `git subtree split` into a separate API repository or organization.
- Preserve `base: './'` in `vite.config.js` so GitHub Pages works cleanly under `/<repo>/` and custom domains.

## Verification Before Every Commit
```bash
npm run check:syntax
npm test
npm run build
```

## Security Guardrails
- Never commit `.env`, `.pem`, `.key`, SSH keys, or `nvapi-*` strings.
- Never place secrets in `VITE_*` variables or `.github/workflows/deploy-pages.yml`.
