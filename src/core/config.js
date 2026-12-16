/**
 * Pure runtime configuration resolver for the self-titled hub.
 * DOM-free so it can be unit-tested directly under Node.
 */

export const DEFAULT_MODEL = 'nvidia/llama-3.3-nemotron-super-49b-v1.5';

export const SUPPORTED_MODELS = Object.freeze([
  'nvidia/llama-3.3-nemotron-super-49b-v1.5',
  'nvidia/nemotron-3-nano-30b-a3b',
  'nvidia/llama-3.1-nemotron-70b-instruct',
  'nvidia/llama-3.1-nemotron-nano-8b-v1',
]);

export const DEFAULT_SYSTEM_PROMPT =
  'You are an operational assistant embedded in the __PROJECT_TITLE__ hub. ' +
  'Provide direct, practical, safety-first guidance in concise structured steps.';

/**
 * Normalize an API base URL (strip trailing slashes, reject invalid protocols).
 * Returns empty string when unconfigured (activates offline Demo Mode).
 */
export function normalizeApiBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid API Base URL: "${trimmed}"`);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported protocol "${parsed.protocol}" — use http:// or https://`);
  }

  return trimmed.replace(/\/+$/, '');
}

/**
 * Resolve effective runtime settings from build-time env, URL query params,
 * and saved overrides. Priority: URL query > saved overrides > build env > defaults.
 */
export function resolveRuntimeConfig({ env = {}, search = '', saved = {} } = {}) {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const rawApi =
    params.get('api') ??
    (typeof saved.apiBaseUrl === 'string' ? saved.apiBaseUrl : undefined) ??
    env.VITE_API_BASE_URL ??
    '';

  let apiBaseUrl = '';
  try {
    apiBaseUrl = normalizeApiBaseUrl(rawApi);
  } catch {
    apiBaseUrl = '';
  }

  const rawModel =
    params.get('model') ??
    saved.model ??
    env.VITE_NEMOTRON_MODEL ??
    DEFAULT_MODEL;

  const model = typeof rawModel === 'string' && rawModel.trim() ? rawModel.trim() : DEFAULT_MODEL;
  const stream = typeof saved.stream === 'boolean' ? saved.stream : true;

  return {
    apiBaseUrl,
    model,
    stream,
    mode: apiBaseUrl ? 'live' : 'demo',
    systemPrompt: DEFAULT_SYSTEM_PROMPT,
  };
}
