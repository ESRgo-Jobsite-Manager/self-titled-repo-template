# Template Setup Checklist

Follow this checklist once after clicking **Use this template** (or running `gh repo create --template`) to turn this template into your self-titled repository. Delete this file when finished.

## 1. Hydrate Placeholders

```bash
bash scripts/init-template.sh
bash scripts/init-template.sh --check
```

Review with `git diff`, install & verify locally (`npm install && npm test && npm run build`), then commit.

## 2. Enable GitHub Settings (Not Copied Automatically by Templates)

- [ ] **GitHub Pages:** Settings → Pages → Source: **GitHub Actions**.
- [ ] **Branch protection:** After the first `branch-guard` run completes, apply the ruleset:
  ```bash
  .github/scripts/apply-branch-protection.sh --dry-run
  .github/scripts/apply-branch-protection.sh
  ```
- [ ] **Local pre-push guard:**
  ```bash
  git config core.hooksPath .githooks
  ```
- [ ] **Private vulnerability reporting:** Settings → Code security → enable Private vulnerability reporting.
- [ ] **Labels:** Create labels referenced by issue templates & Dependabot:
  ```bash
  for l in api dependencies javascript ci; do gh label create "$l" 2>/dev/null || true; done
  ```

## 3. Connect Your Nemotron API Gateway

Choose one of two paths:

- [ ] **Path A (In-repo Cloudflare Worker):**
  ```bash
  cd api-proxy
  npx wrangler secret put NVIDIA_API_KEY
  npx wrangler deploy
  ```
- [ ] **Path B (Separate API repository or organization):**
  Split `api-proxy/` into your dedicated API repo/org (see [api-proxy/README.md](api-proxy/README.md)) and deploy it there.

Then wire GitHub Pages to your deployed URL:
- [ ] Settings → Secrets and variables → Actions → **Variables** → add `VITE_API_BASE_URL` = `https://<your-worker-or-api-domain>`
- [ ] Optional: add `VITE_NEMOTRON_MODEL` = `nvidia/llama-3.3-nemotron-super-49b-v1.5`
- [ ] Run **Actions → Deploy GitHub Pages** and test `/health` from the live site.

## 4. Customize Content

- [ ] Update the starter prompt chips in `index.html` and `DEFAULT_SYSTEM_PROMPT` in `src/core/config.js`.
- [ ] Update `CHANGELOG.md` and `README.md` with your organization's specifics.
- [ ] Delete `TEMPLATE_SETUP.md` once setup is complete.
