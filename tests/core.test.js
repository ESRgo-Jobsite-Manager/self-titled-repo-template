import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MODEL,
  normalizeApiBaseUrl,
  resolveRuntimeConfig,
} from '../src/core/config.js';
import {
  appendMessage,
  buildApiMessages,
  createSession,
  exportSessionJson,
} from '../src/core/session.js';

test('normalizeApiBaseUrl strips trailing slashes and accepts http/https', () => {
  assert.equal(normalizeApiBaseUrl('https://api.example.workers.dev///'), 'https://api.example.workers.dev');
  assert.equal(normalizeApiBaseUrl('  http://localhost:8787/ '), 'http://localhost:8787');
  assert.equal(normalizeApiBaseUrl(''), '');
  assert.equal(normalizeApiBaseUrl('   '), '');
});

test('normalizeApiBaseUrl rejects invalid URLs and unsafe protocols', () => {
  assert.throws(() => normalizeApiBaseUrl('not-a-url'), /Invalid API Base URL/);
  assert.throws(() => normalizeApiBaseUrl('javascript:alert(1)'), /Unsupported protocol/);
  assert.throws(() => normalizeApiBaseUrl('ftp://files.example.com'), /Unsupported protocol/);
});

test('resolveRuntimeConfig respects priority: query > saved > env > defaults', () => {
  const fromDefaults = resolveRuntimeConfig();
  assert.equal(fromDefaults.mode, 'demo');
  assert.equal(fromDefaults.model, DEFAULT_MODEL);

  const fromEnv = resolveRuntimeConfig({
    env: { VITE_API_BASE_URL: 'https://env.example.com/', VITE_NEMOTRON_MODEL: 'nvidia/nemotron-3-nano-30b-a3b' },
  });
  assert.equal(fromEnv.apiBaseUrl, 'https://env.example.com');
  assert.equal(fromEnv.mode, 'live');
  assert.equal(fromEnv.model, 'nvidia/nemotron-3-nano-30b-a3b');

  const fromQuery = resolveRuntimeConfig({
    env: { VITE_API_BASE_URL: 'https://env.example.com' },
    saved: { apiBaseUrl: 'https://saved.example.com', stream: false },
    search: '?api=https://query.example.com/&model=nvidia/llama-3.1-nemotron-nano-8b-v1',
  });
  assert.equal(fromQuery.apiBaseUrl, 'https://query.example.com');
  assert.equal(fromQuery.model, 'nvidia/llama-3.1-nemotron-nano-8b-v1');
  assert.equal(fromQuery.stream, false);
});

test('session builds OpenAI-compatible message payloads and JSON exports', () => {
  let s = createSession('Be concise.');
  s = appendMessage(s, 'user', 'Check site readiness');
  s = appendMessage(s, 'assistant', 'All gates cleared.');

  const apiMessages = buildApiMessages(s);
  assert.deepEqual(apiMessages, [
    { role: 'system', content: 'Be concise.' },
    { role: 'user', content: 'Check site readiness' },
    { role: 'assistant', content: 'All gates cleared.' },
  ]);

  const parsed = JSON.parse(exportSessionJson(s, { mode: 'demo' }));
  assert.equal(parsed.schema, 'self-titled-hub.transcript.v1');
  assert.equal(parsed.messages.length, 2);
  assert.equal(parsed.runtime.mode, 'demo');
});
