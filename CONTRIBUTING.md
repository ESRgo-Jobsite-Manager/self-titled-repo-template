# Contributing to __PROJECT_TITLE__

## Workflow
1. Branch from `main` using a descriptive name (`feature/...`, `fix/...`, `docs/...`).
2. Keep commits clean and atomic: one-line subject (<= 72 chars), blank line, concise body.
3. Run verification locally before opening a Pull Request:
   ```bash
   npm run check:syntax
   npm test
   npm run build
   ```
4. Never commit `.env` files, private keys, or `nvapi-*` tokens.
5. Enable the local pre-push hook once per clone:
   ```bash
   git config core.hooksPath .githooks
   ```
