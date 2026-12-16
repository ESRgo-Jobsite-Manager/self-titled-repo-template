# Decoupled Nemotron API Proxy (`api-proxy/`)

GitHub Pages is static HTML/JS/CSS—never bake `NVIDIA_API_KEY` into the frontend bundle.
This folder is a self-contained, zero-dependency OpenAI-compatible gateway that holds your key
server-side, enforces CORS for `https://__OWNER__.github.io`, validates payloads, and streams
Server-Sent Events (SSE) straight from NVIDIA NIM Nemotron.

## Option A — Run Locally Against Vite Dev

```bash
cp .env.example .env
# Edit .env with your real NVIDIA_API_KEY (never committed; blocked by .gitignore & branch-guard)
npm run proxy:dev
# In a second terminal:
npm run dev
```

## Option B — Deploy as a Cloudflare Worker (Free Tier)

```bash
cd api-proxy
npx wrangler secret put NVIDIA_API_KEY
npx wrangler deploy
```

Then point GitHub Pages at your deployed Worker URL:
- GitHub repo → **Settings → Secrets and variables → Actions → Variables**
- Add `VITE_API_BASE_URL` = `https://<your-worker>.workers.dev`
- Re-run **Deploy GitHub Pages** (or push to `main`).

## Option C — Split Into a Separate API Repository or Organization

Because `api-proxy/` has zero couplings to the frontend build, you can extract it cleanly into a
dedicated repository or organization (for example, `ESRgo-API/nemotron-gateway`) at any time:

```bash
git subtree split --prefix=api-proxy -b nemotron-api-split
# Push that branch to your dedicated API repo:
git push git@github.com:<API_ORG>/<API_REPO>.git nemotron-api-split:main
```

Update `ALLOWED_ORIGINS` in `wrangler.toml` to list all GitHub Pages origins that should share the
gateway, deploy it once, and set `VITE_API_BASE_URL` on each self-titled repository.
