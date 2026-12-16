import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkProxyHealth,
  parseSseBuffer,
  sendNemotronChat,
} from '../src/api/nemotronClient.js';

test('parseSseBuffer extracts token deltas and preserves incomplete tail', () => {
  const chunk =
    'data: {"choices":[{"delta":{"content":"Hello "}}]}\n' +
    'data: {"choices":[{"delta":{"content":"world"}}]}\n' +
    'data: {"choices":[{"delta":{"content":"partial';

  const { events, remainder } = parseSseBuffer(chunk);
  assert.equal(events.length, 2);
  assert.equal(events[0].delta, 'Hello ');
  assert.equal(events[1].delta, 'world');
  assert.match(remainder, /partial$/);
});

test('sendNemotronChat falls back to offline Demo Mode when apiBaseUrl is blank', async () => {
  const tokens = [];
  const res = await sendNemotronChat({
    apiBaseUrl: '',
    messages: [{ role: 'user', content: 'Prepare morning briefing' }],
    stream: true,
    onToken: (t) => tokens.push(t),
  });

  assert.equal(res.mode, 'demo');
  assert.match(res.content, /Demo Mode/);
  assert.equal(tokens.join(''), res.content);
});

test('sendNemotronChat parses live SSE stream from proxy', async () => {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"Safety "}}]}\n\n'));
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"first."}}]}\n\n'));
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });

  const mockFetch = async (url, init) => {
    assert.equal(url, 'https://proxy.example.dev/v1/chat/completions');
    assert.equal(init.method, 'POST');
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  };

  const streamed = [];
  const res = await sendNemotronChat({
    apiBaseUrl: 'https://proxy.example.dev/',
    messages: [{ role: 'user', content: 'Rule 1?' }],
    stream: true,
    onToken: (t) => streamed.push(t),
    fetchImpl: mockFetch,
  });

  assert.equal(res.mode, 'live');
  assert.equal(res.content, 'Safety first.');
  assert.equal(streamed.join(''), 'Safety first.');
});

test('checkProxyHealth handles demo mode and live proxy health endpoint', async () => {
  const demo = await checkProxyHealth('');
  assert.equal(demo.ok, true);
  assert.equal(demo.mode, 'demo');

  const live = await checkProxyHealth('https://proxy.example.dev', {
    fetchImpl: async (url) => {
      assert.equal(url, 'https://proxy.example.dev/health');
      return new Response(JSON.stringify({ status: 'ok', defaultModel: 'nvidia/nemotron-3-nano-30b-a3b' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  assert.equal(live.ok, true);
  assert.equal(live.mode, 'live');
  assert.equal(live.detail, 'ok');
});
