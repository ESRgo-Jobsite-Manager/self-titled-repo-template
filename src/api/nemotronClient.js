/**
 * Nemotron OpenAI-Compatible API Client for GitHub Pages.
 *
 * Security invariant:
 *   This module NEVER handles or stores an NVIDIA_API_KEY.
 *   In production, `apiBaseUrl` points to either:
 *     1. The bundled Cloudflare Worker in `api-proxy/`, OR
 *     2. A dedicated API service hosted in a separate repository/organization.
 *   When `apiBaseUrl` is blank, the client runs in deterministic offline Demo Mode.
 */

import { DEFAULT_MODEL, normalizeApiBaseUrl } from '../core/config.js';

/**
 * Parse a single SSE chunk buffer into complete `data:` payload objects
 * and return the remaining unparsed buffer tail.
 */
export function parseSseBuffer(buffer) {
  const events = [];
  const lines = buffer.split(/\r?\n/);
  const remainder = lines.pop() ?? '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(':')) continue;
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') {
      events.push({ done: true });
      continue;
    }
    try {
      const parsed = JSON.parse(data);
      const delta = parsed?.choices?.[0]?.delta?.content ?? '';
      if (delta) {
        events.push({ done: false, delta, raw: parsed });
      }
    } catch {
      // Ignore malformed/partial comments from upstream proxies
    }
  }

  return { events, remainder };
}

/**
 * Generate a helpful offline Demo Mode reply so freshly deployed GitHub Pages
 * sites are immediately interactive before a live Nemotron proxy is connected.
 */
export function buildDemoReply(messages, model) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const summary = lastUser.length > 120 ? `${lastUser.slice(0, 117)}...` : lastUser;
  return [
    `[Demo Mode — no live Nemotron proxy configured]`,
    ``,
    `Model target: ${model}`,
    `Received request: "${summary || 'Hello'}"`,
    ``,
    `To connect live NVIDIA Nemotron responses:`,
    `1. Deploy api-proxy/ (Cloudflare Worker) or point at your separate API repo/org.`,
    `2. Set NVIDIA_API_KEY as a server-side secret (never in GitHub Pages).`,
    `3. Enter your proxy base URL in the Endpoint panel or set GitHub Actions variable VITE_API_BASE_URL.`,
  ].join('\n');
}

/**
 * Check health of a configured Nemotron proxy (`GET <apiBaseUrl>/health`).
 */
export async function checkProxyHealth(apiBaseUrl, { fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  const base = normalizeApiBaseUrl(apiBaseUrl);
  if (!base) {
    return { ok: true, mode: 'demo', latencyMs: 0, detail: 'Offline Demo Mode active' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();

  try {
    const res = await fetchImpl(`${base}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - started);
    if (!res.ok) {
      return {
        ok: false,
        mode: 'live',
        status: res.status,
        latencyMs,
        detail: `Proxy returned HTTP ${res.status}`,
      };
    }
    const body = await res.json().catch(() => ({}));
    return {
      ok: true,
      mode: 'live',
      status: res.status,
      latencyMs,
      detail: body.status || 'healthy',
      upstream: body.upstream || null,
      defaultModel: body.defaultModel || null,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      ok: false,
      mode: 'live',
      latencyMs,
      detail: err.name === 'AbortError' ? 'Health check timed out' : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Send a chat completion request to the Nemotron proxy (streaming or buffered).
 */
export async function sendNemotronChat({
  apiBaseUrl = '',
  model = DEFAULT_MODEL,
  messages = [],
  temperature = 0.2,
  maxTokens = 1024,
  stream = true,
  signal,
  onToken,
  fetchImpl = globalThis.fetch,
}) {
  const base = normalizeApiBaseUrl(apiBaseUrl);
  const started = performance.now();

  if (!base) {
    const content = buildDemoReply(messages, model);
    if (stream && typeof onToken === 'function') {
      const words = content.split(/(\s+)/);
      for (const chunk of words) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        onToken(chunk);
      }
    }
    return {
      content,
      model,
      mode: 'demo',
      latencyMs: Math.round(performance.now() - started),
    };
  }

  const endpoint = `${base}/v1/chat/completions`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: stream ? 'text/event-stream, application/json' : 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream,
    }),
    signal,
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || errJson?.error || detail;
    } catch {
      const errText = await response.text().catch(() => '');
      if (errText) detail = errText.slice(0, 240);
    }
    throw new Error(`Nemotron proxy error (${response.status}): ${detail}`);
  }

  const contentType = response.headers.get('content-type') || '';

  if (stream && contentType.includes('text/event-stream') && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, remainder } = parseSseBuffer(buffer);
      buffer = remainder;
      for (const evt of events) {
        if (evt.done) break;
        if (evt.delta) {
          fullText += evt.delta;
          if (typeof onToken === 'function') onToken(evt.delta);
        }
      }
    }

    return {
      content: fullText,
      model,
      mode: 'live',
      latencyMs: Math.round(performance.now() - started),
    };
  }

  const json = await response.json();
  const content = json?.choices?.[0]?.message?.content ?? '';
  if (typeof onToken === 'function' && content) {
    onToken(content);
  }
  return {
    content,
    model: json?.model || model,
    mode: 'live',
    usage: json?.usage || null,
    latencyMs: Math.round(performance.now() - started),
  };
}
