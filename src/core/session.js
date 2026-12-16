/**
 * Pure conversation session state for the interactive Nemotron console.
 * Zero DOM dependencies for clean unit testing and deterministic exports.
 */

export const MAX_HISTORY_MESSAGES = 24;

export function createSession(systemPrompt) {
  return {
    createdAt: new Date().toISOString(),
    systemPrompt: String(systemPrompt || ''),
    messages: [],
  };
}

export function appendMessage(session, role, content, meta = {}) {
  if (!['user', 'assistant', 'system'].includes(role)) {
    throw new Error(`Unsupported message role: ${role}`);
  }
  const text = String(content ?? '');
  const entry = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    role,
    content: text,
    timestamp: new Date().toISOString(),
    ...meta,
  };
  const nextMessages = [...session.messages, entry].slice(-MAX_HISTORY_MESSAGES);
  return {
    ...session,
    messages: nextMessages,
  };
}

export function buildApiMessages(session) {
  const payload = [];
  if (session.systemPrompt.trim()) {
    payload.push({ role: 'system', content: session.systemPrompt.trim() });
  }
  for (const msg of session.messages) {
    if (msg.role === 'user' || msg.role === 'assistant') {
      payload.push({ role: msg.role, content: msg.content });
    }
  }
  return payload;
}

export function exportSessionJson(session, runtimeMeta = {}) {
  return JSON.stringify(
    {
      schema: 'self-titled-hub.transcript.v1',
      exportedAt: new Date().toISOString(),
      runtime: runtimeMeta,
      ...session,
    },
    null,
    2,
  );
}
