# Security Policy

## Secret Handling Rules
- **GitHub Pages is public static hosting.** Never store `NVIDIA_API_KEY` or any credential in `index.html`, `src/`, `VITE_*` variables, or Git history.
- Keep all upstream API keys inside server-side secret stores (Cloudflare Worker secrets, dedicated API host environment, or local gitignored `.env`).
- CI (`ci.yml`) and `branch-guard.yml` automatically fail builds if `.env`, key files, or `nvapi-` key patterns appear in tracked files or `dist/`.

## Reporting a Vulnerability
Please report security issues privately using GitHub Private Vulnerability Reporting:
`https://github.com/__OWNER__/__PROJECT_SLUG__/security/advisories/new`

Do not open public issues for active vulnerabilities or exposed credentials.
