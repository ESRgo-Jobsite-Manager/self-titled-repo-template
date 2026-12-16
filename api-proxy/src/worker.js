/**
 * Decoupled NVIDIA Nemotron API Gateway (Cloudflare Worker + Node compatible).
 *
 * Deploy right out of this repository OR split `api-proxy/` into its own
 * dedicated API repository / organization.
 *
 * Secrets (set via `wrangler secret put` or local `.env` — NEVER committed):
 *   NVIDIA_API_KEY         — NVIDIA NIM API key (nvapi-...)
 *
 * Non-secret env vars (wrangler.toml or runtime env):
 *   UPSTREAM_BASE_URL      — default: https://integrate.api.nvidia.com/v1
 *   NEMOTRON_DEFAULT_MODEL — default: nvidia/llama-3.3-nemotron-super-49b-v1.5
 *   ALLOWED_ORIGINS        — comma-separated CORS origin allowlist
 *   ALLOWED_MODELS         — optional comma-separated model allowlist
 *   MAX_TOKENS_CAP         — hard upper bound for max_tokens (default: 2048)
 */

const DEFAULT_UPSTREAM = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nvidia/llama-3.3-nemotron-super-49b-v1.5';
const DEFAULT_MAX_TOKENS_CAP = 2048;
const MAX_MESSAGES = 32;

export function parseCsvList(value) {
  if (!value || typeof value !== 'string') return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveCorsHeaders(requestOrigin, allowedOriginsRaw) {
  const allowed = parseCsvList(allowedOriginsRaw);
  let allowOrigin = '';

  if (allowed.includes('*')) {
    allowOrigin = '*';
  } else if (requestOrigin && allowed.includes(requestOrigin)) {
    allowOrigin = requestOrigin;
  }

  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };

  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }

  return { headers, allowed: Boolean(allowOrigin) || !requestOrigin };
}

export function validateChatPayload(body, env = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return { ok: false, status: 400, error: '`messages` must be a non-empty array.' };
  }

  if (body.messages.length > MAX_MESSAGES) {
    return { ok: false, status: 400, error: `At most ${MAX_MESSAGES} messages are allowed.` };
  }

  const sanitizedMessages = [];
  for (const msg of body.messages) {
    if (!msg || typeof msg !== 'object') {
      return { ok: false, status: 400, error: 'Each message must be an object.' };
    }
    if (!['system', 'user', 'assistant'].includes(msg.role)) {
      return { ok: false, status: 400, error: `Unsupported role: ${String(msg.role)}` };
    }
    if (typeof msg.content !== 'string' || !msg.content.trim()) {
      return { ok: false, status: 400, error: 'Each message requires non-empty string content.' };
    }
    sanitizedMessages.push({
      role: msg.role,
      content: msg.content.slice(0, 16000),
    });
  }

  const defaultModel = env.NEMOTRON_DEFAULT_MODEL || DEFAULT_MODEL;
  const requestedModel = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : defaultModel;
  const allowedModels = parseCsvList(env.ALLOWED_MODELS);
  if (allowedModels.length > 0 && !allowedModels.includes(requestedModel)) {
    return {
      ok: false,
      status: 403,
      error: `Model "${requestedModel}" is not in ALLOWED_MODELS.`,
    };
  }

  const cap = Number(env.MAX_TOKENS_CAP) || DEFAULT_MAX_TOKENS_CAP;
  const requestedMax = Number(body.max_tokens);
  const maxTokens =
    Number.isFinite(requestedMax) && requestedMax > 0
      ? Math.min(Math.floor(requestedMax), cap)
      : Math.min(1024, cap);

  const requestedTemp = Number(body.temperature);
  const temperature =
    Number.isFinite(requestedTemp) && requestedTemp >= 0 && requestedTemp <= 2
      ? requestedTemp
      : 0.2;

  return {
    ok: true,
    payload: {
      model: requestedModel,
      messages: sanitizedMessages,
      max_tokens: maxTokens,
      temperature,
      stream: Boolean(body.stream),
    },
  };
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...extraHeaders,
    },
  });
}

export async function handleRequest(request, env = {}, { fetchImpl = globalThis.fetch } = {}) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin') || '';
  const { headers: corsHeaders, allowed: corsAllowed } = resolveCorsHeaders(
    origin,
    env.ALLOWED_ORIGINS || '*',
  );

  if (request.method === 'OPTIONS') {
    if (!corsAllowed) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, corsHeaders);
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (origin && !corsAllowed) {
    return jsonResponse({ error: `Origin "${origin}" is not in ALLOWED_ORIGINS.` }, 403, corsHeaders);
  }

  const upstreamBase = (env.UPSTREAM_BASE_URL || DEFAULT_UPSTREAM).replace(/\/+$/, '');
  const defaultModel = env.NEMOTRON_DEFAULT_MODEL || DEFAULT_MODEL;

  if (request.method === 'GET' && url.pathname === '/health') {
    return jsonResponse(
      {
        status: 'ok',
        service: '__PROJECT_SLUG__-nemotron-proxy',
        upstream: upstreamBase,
        defaultModel,
        keyConfigured: Boolean(env.NVIDIA_API_KEY),
      },
      200,
      corsHeaders,
    );
  }

  if (request.method === 'GET' && url.pathname === '/v1/models') {
    const allowedModels = parseCsvList(env.ALLOWED_MODELS);
    const models =
      allowedModels.length > 0
        ? allowedModels
        : [
            defaultModel,
            'nvidia/nemotron-3-nano-30b-a3b',
            'nvidia/llama-3.1-nemotron-70b-instruct',
            'nvidia/llama-3.1-nemotron-nano-8b-v1',
          ];
    return jsonResponse(
      {
        object: 'list',
        data: [...new Set(models)].map((id) => ({ id, object: 'model', owned_by: 'nvidia' })),
      },
      200,
      corsHeaders,
    );
  }

  if (request.method === 'POST' && url.pathname === '/v1/chat/completions') {
    if (!env.NVIDIA_API_KEY) {
      return jsonResponse(
        { error: 'Server missing NVIDIA_API_KEY secret. Configure it on the proxy host.' },
        503,
        corsHeaders,
      );
    }

    let rawBody;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400, corsHeaders);
    }

    const validation = validateChatPayload(rawBody, env);
    if (!validation.ok) {
      return jsonResponse({ error: validation.error }, validation.status, corsHeaders);
    }

    const upstreamRes = await fetchImpl(`${upstreamBase}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.NVIDIA_API_KEY}`,
        'Content-Type': 'application/json',
        Accept: validation.payload.stream ? 'text/event-stream' : 'application/json',
      },
      body: JSON.stringify(validation.payload),
    });

    const passthroughHeaders = new Headers(corsHeaders);
    passthroughHeaders.set(
      'Content-Type',
      upstreamRes.headers.get('Content-Type') ||
        (validation.payload.stream ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8'),
    );
    if (validation.payload.stream) {
      passthroughHeaders.set('Cache-Control', 'no-cache');
    }

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: passthroughHeaders,
    });
  }

  return jsonResponse({ error: `Route not found: ${request.method} ${url.pathname}` }, 404, corsHeaders);
}

export default {
  fetch(request, env) {
    return handleRequest(request, env);
  },
};
