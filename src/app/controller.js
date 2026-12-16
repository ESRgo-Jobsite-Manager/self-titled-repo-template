import { normalizeApiBaseUrl, resolveRuntimeConfig } from '../core/config.js';
import {
  appendMessage,
  buildApiMessages,
  createSession,
  exportSessionJson,
} from '../core/session.js';
import { checkProxyHealth, sendNemotronChat } from '../api/nemotronClient.js';

const STORAGE_KEY = 'self_titled_hub_runtime_v1';
const THEME_KEY = 'self_titled_hub_theme_v1';

function loadSavedConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveConfig(cfg) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        apiBaseUrl: cfg.apiBaseUrl,
        model: cfg.model,
        stream: cfg.stream,
      }),
    );
  } catch {
    // Storage disabled (private browsing / sandbox)
  }
}

function createMessageElement(role, initialText = '') {
  const article = document.createElement('article');
  article.className = `msg msg-${role}`;

  const header = document.createElement('header');
  header.className = 'msg-meta';
  header.textContent = role === 'user' ? 'Operator' : role === 'assistant' ? 'Nemotron' : 'System';

  const body = document.createElement('pre');
  body.className = 'msg-body';
  body.textContent = initialText;

  article.append(header, body);
  return { article, body };
}

export function initApp() {
  const els = {
    badge: document.getElementById('connection-badge'),
    badgeLabel: document.getElementById('connection-label'),
    themeToggle: document.getElementById('theme-toggle'),
    healthBtn: document.getElementById('health-btn'),
    configForm: document.getElementById('config-form'),
    apiInput: document.getElementById('api-base-url'),
    modelSelect: document.getElementById('model-select'),
    streamToggle: document.getElementById('stream-toggle'),
    diagMode: document.getElementById('diag-mode'),
    diagLatency: document.getElementById('diag-latency'),
    transcript: document.getElementById('transcript'),
    promptForm: document.getElementById('prompt-form'),
    promptInput: document.getElementById('prompt-input'),
    statusMessage: document.getElementById('status-message'),
    sendBtn: document.getElementById('send-btn'),
    stopBtn: document.getElementById('stop-btn'),
    clearBtn: document.getElementById('clear-btn'),
    exportBtn: document.getElementById('export-btn'),
    quickChips: document.querySelectorAll('[data-prompt]'),
  };

  let config = resolveRuntimeConfig({
    env: import.meta.env ?? {},
    search: window.location.search,
    saved: loadSavedConfig(),
  });

  let session = createSession(config.systemPrompt);
  let activeAbort = null;

  // Theme initialization
  const savedTheme = (() => {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  })();
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.dataset.theme = savedTheme;
  }

  function syncUiFromConfig() {
    els.apiInput.value = config.apiBaseUrl;
    if (![...els.modelSelect.options].some((o) => o.value === config.model)) {
      const opt = document.createElement('option');
      opt.value = config.model;
      opt.textContent = config.model;
      els.modelSelect.append(opt);
    }
    els.modelSelect.value = config.model;
    els.streamToggle.checked = config.stream;

    const isLive = Boolean(config.apiBaseUrl);
    els.badge.dataset.state = isLive ? 'live' : 'demo';
    els.badgeLabel.textContent = isLive ? 'Live Proxy' : 'Demo Mode';
    els.diagMode.textContent = isLive ? `Live (${config.apiBaseUrl})` : 'Demo (offline)';
  }

  function setBusy(busy, message = '') {
    els.sendBtn.disabled = busy;
    els.promptInput.disabled = busy;
    els.stopBtn.hidden = !busy;
    els.statusMessage.textContent = message;
  }

  function scrollTranscript() {
    els.transcript.scrollTop = els.transcript.scrollHeight;
  }

  async function runHealthCheck() {
    els.healthBtn.disabled = true;
    els.statusMessage.textContent = 'Checking endpoint health...';
    const result = await checkProxyHealth(config.apiBaseUrl);
    els.healthBtn.disabled = false;
    els.diagLatency.textContent = `${result.latencyMs} ms`;

    if (result.ok) {
      els.badge.dataset.state = result.mode === 'live' ? 'live' : 'demo';
      els.badgeLabel.textContent = result.mode === 'live' ? 'Proxy Online' : 'Demo Mode';
      els.statusMessage.textContent = `Health OK: ${result.detail}`;
    } else {
      els.badge.dataset.state = 'error';
      els.badgeLabel.textContent = 'Proxy Offline';
      els.statusMessage.textContent = `Health failed: ${result.detail}`;
    }
  }

  async function submitPrompt(promptText) {
    const text = promptText.trim();
    if (!text || activeAbort) return;

    session = appendMessage(session, 'user', text);
    const userEl = createMessageElement('user', text);
    els.transcript.append(userEl.article);

    const assistantEl = createMessageElement('assistant', '');
    assistantEl.article.classList.add('is-streaming');
    els.transcript.append(assistantEl.article);
    scrollTranscript();

    activeAbort = new AbortController();
    setBusy(true, config.apiBaseUrl ? `Calling ${config.model}...` : 'Generating Demo Mode response...');

    try {
      const result = await sendNemotronChat({
        apiBaseUrl: config.apiBaseUrl,
        model: config.model,
        messages: buildApiMessages(session),
        stream: config.stream,
        signal: activeAbort.signal,
        onToken(delta) {
          assistantEl.body.textContent += delta;
          scrollTranscript();
        },
      });

      if (!assistantEl.body.textContent) {
        assistantEl.body.textContent = result.content;
      }
      session = appendMessage(session, 'assistant', result.content, {
        model: result.model,
        mode: result.mode,
        latencyMs: result.latencyMs,
      });
      els.diagLatency.textContent = `${result.latencyMs} ms`;
      els.statusMessage.textContent = `Done in ${result.latencyMs} ms (${result.mode})`;
    } catch (err) {
      if (err.name === 'AbortError') {
        assistantEl.body.textContent += '\n[Stopped by operator]';
        els.statusMessage.textContent = 'Request cancelled.';
      } else {
        assistantEl.article.classList.add('msg-error');
        assistantEl.body.textContent = `Error: ${err.message}`;
        els.badge.dataset.state = 'error';
        els.badgeLabel.textContent = 'Request Failed';
        els.statusMessage.textContent = err.message;
      }
    } finally {
      assistantEl.article.classList.remove('is-streaming');
      activeAbort = null;
      setBusy(false, els.statusMessage.textContent);
      els.promptInput.focus();
    }
  }

  // Event listeners
  els.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
  });

  els.configForm.addEventListener('submit', (e) => {
    e.preventDefault();
    try {
      const apiBaseUrl = normalizeApiBaseUrl(els.apiInput.value);
      config = {
        ...config,
        apiBaseUrl,
        model: els.modelSelect.value,
        stream: els.streamToggle.checked,
        mode: apiBaseUrl ? 'live' : 'demo',
      };
      saveConfig(config);
      syncUiFromConfig();
      els.statusMessage.textContent = apiBaseUrl
        ? `Endpoint updated: ${apiBaseUrl}`
        : 'Switched to offline Demo Mode.';
    } catch (err) {
      els.statusMessage.textContent = err.message;
    }
  });

  els.healthBtn.addEventListener('click', runHealthCheck);

  els.promptForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = els.promptInput.value;
    els.promptInput.value = '';
    submitPrompt(val);
  });

  els.promptInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      els.promptForm.requestSubmit();
    }
  });

  els.stopBtn.addEventListener('click', () => {
    if (activeAbort) activeAbort.abort();
  });

  els.clearBtn.addEventListener('click', () => {
    if (activeAbort) activeAbort.abort();
    session = createSession(config.systemPrompt);
    els.transcript.innerHTML = '';
    const sys = createMessageElement('system', 'Transcript cleared. Ready for next command.');
    els.transcript.append(sys.article);
    els.statusMessage.textContent = 'Cleared.';
  });

  els.exportBtn.addEventListener('click', () => {
    const json = exportSessionJson(session, {
      mode: config.mode,
      model: config.model,
      apiBaseUrl: config.apiBaseUrl || null,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `__PROJECT_SLUG__-transcript-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  for (const chip of els.quickChips) {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt') || '';
      els.promptInput.value = prompt;
      els.promptInput.focus();
    });
  }

  syncUiFromConfig();
}
