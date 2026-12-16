import test from 'node:test';
import assert from 'node:assert/strict';
import {
  handleRequest,
  resolveCorsHeaders,
  validateChatPayload,
} from '../api-proxy/src/worker.js';

test('resolveCorsHeaders enforces origin allowlist', () => {
  const ok = resolveCorsHeaders(
    'https://esrgo-jobsite-manager.github.io',
    'https://esrgo-jobsite-manager.github.io,http://localhost:5173',
  );
  assert.equal(ok.allowed, true);
  assert.equal(ok.headers['Access-Control-Allow-Origin'], 'https://esrgo-jobsite-manager.github.io');

  const denied = resolveCorsHeaders(
    'https://evil.example.com',
    'https://esrgo-jobsite-manager.github.io',
  );
  assert.equal(denied.allowed, false);
  assert.equal(denied.headers['Access-Control-Allow-Origin'], undefined);
});

test('validateChatPayload caps max_tokens and enforces model allowlist', () => {
  const valid = validateChatPayload(
    {
      model: 'nvidia/nemotron-3-nano-30b-a3b',
      messages: [{ role: 'user', content: 'Checklist please' }],
      max_tokens: 999999,
      stream: true,
    },
    { MAX_TOKENS_CAP: '1500', ALLOWED_MODELS: 'nvidia/nemotron-3-nano-30b-a3b' },
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.payload.max_tokens, 1500);

  const rejectedModel = validateChatPayload(
    {
      model: 'unauthorized/model',
      messages: [{ role: 'user', content: 'Hi' }],
    },
    { ALLOWED_MODELS: 'nvidia/nemotron-3-nano-30b-a3b' },
  );
  assert.equal(rejectedModel.ok, false);
  assert.equal(rejectedModel.status, 403);
});

test('worker /health returns metadata without exposing secret', async () => {
  const req = new Request('https://proxy.test/health', {
    method: 'GET',
    headers: { Origin: 'https://esrgo-jobsite-manager.github.io' },
  });
  const res = await handleRequest(req, {
    NVIDIA_API_KEY: 'nvapi-super-secret',
    ALLOWED_ORIGINS: 'https://esrgo-jobsite-manager.github.io',
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.keyConfigured, true);
  assert.equal(JSON.stringify(body).includes('nvapi-super-secret'), false);
});

test('worker rejects missing API key with 503 and forwards authorized calls', async () => {
  const missingKeyReq = new Request('https://proxy.test/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Ping' }] }),
  });
  const missingKeyRes = await handleRequest(missingKeyReq, { ALLOWED_ORIGINS: '*' });
  assert.equal(missingKeyRes.status, 503);

  let capturedAuth = '';
  const liveReq = new Request('https://proxy.test/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5173',
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: 'Status report' }],
      stream: false,
    }),
  });
  const liveRes = await handleRequest(
    liveReq,
    {
      NVIDIA_API_KEY: 'nvapi-test-token',
      ALLOWED_ORIGINS: 'http://localhost:5173',
    },
    {
      fetchImpl: async (url, init) => {
        assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions');
        capturedAuth = init.headers.Authorization;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: 'All systems nominal.' } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    },
  );
  assert.equal(liveRes.status, 200);
  assert.equal(capturedAuth, 'Bearer nvapi-test-token');
  const data = await liveRes.json();
  assert.equal(data.choices[0].message.content, 'All systems nominal.');
});
