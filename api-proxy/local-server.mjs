#!/usr/bin/env node
/**
 * Zero-dependency local Node HTTP bridge for `api-proxy/src/worker.js`.
 * Reads optional `.env` from the repository root (never committed) and serves
 * the exact same Worker routes on http://localhost:8787 for local Vite dev.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleRequest } from './src/worker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(path.join(repoRoot, '.env'));

const port = Number(process.env.PORT) || 8787;
const env = {
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY || '',
  UPSTREAM_BASE_URL: process.env.UPSTREAM_BASE_URL || 'https://integrate.api.nvidia.com/v1',
  NEMOTRON_DEFAULT_MODEL:
    process.env.NEMOTRON_DEFAULT_MODEL || 'nvidia/llama-3.3-nemotron-super-49b-v1.5',
  ALLOWED_ORIGINS:
    process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173',
  ALLOWED_MODELS: process.env.ALLOWED_MODELS || '',
  MAX_TOKENS_CAP: process.env.MAX_TOKENS_CAP || '2048',
};

const server = http.createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const url = `http://localhost:${port}${req.url || '/'}`;

    const webReq = new Request(url, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    });

    const webRes = await handleRequest(webReq, env);
    res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));

    if (webRes.body) {
      const reader = webRes.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
    }
    res.end();
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message || 'Internal proxy error' }));
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Nemotron local proxy listening on http://127.0.0.1:${port}`);
  console.log(`Upstream: ${env.UPSTREAM_BASE_URL}`);
  console.log(`Key configured: ${env.NVIDIA_API_KEY ? 'yes' : 'NO (set NVIDIA_API_KEY in .env)'}`);
});
