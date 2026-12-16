# Changelog

All notable changes to `__PROJECT_TITLE__` will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [Unreleased]

### Added
- Self-titled organization hub template with Vite 6 + Vanilla ES Modules GitHub Pages UI.
- OpenAI-compatible NVIDIA Nemotron SSE streaming client (`src/api/nemotronClient.js`) with offline Demo Mode and `/health` diagnostics.
- Decoupled Cloudflare Worker + local Node API proxy (`api-proxy/`) ready for in-repo deployment or extraction to a separate API repository/organization.
- Full GitHub Actions governance suite: CI matrix, Pages deploy, CodeQL + npm audit, branch guard, release packaging, Dependabot, rulesets, issue forms, and pre-push hook.
- One-command placeholder hydrator (`scripts/init-template.sh`).
