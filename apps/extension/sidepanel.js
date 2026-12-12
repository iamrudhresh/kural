/* global readPage, fillPage */
// The side panel: reads the open form, sends one turn to the Flow API, shows the
// read-back, and fills the page only after yes. The page is never submitted.

const DEFAULT_API = 'https://kural-saatchi.vercel.app';
const $ = (id) => document.getElementById(id);
let pending = null;

async function settings() {
  const s = await chrome.storage.local.get({ api: DEFAULT_API, lang: 'en' });
  $('api').value = s.api;
  $('lang').value = s.lang;
  return s;
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function inPage(tab, func, args = []) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func, args });
  return res?.result;
}

async function countBoxes() {
  try {
    const fields = await inPage(await activeTab(), readPage);
    $('boxes').textContent = fields?.length ? `This page has ${fields.length} boxes: ${fields.map((f) => f.label || f.ref).slice(0, 6).join(', ')}${fields.length > 6 ? '…' : ''}` : 'No form boxes found on this page.';
  } catch {
    $('boxes').textContent = 'Flow cannot read this page (browser pages and the Web Store are off limits).';
  }
}

async function send() {
  const text = $('say').value.trim();
  if (!text) return;
  $('status').textContent = 'Reading the page…';
  const { api } = await settings();
  const tab = await activeTab();
  let pageFields = [];
  try { pageFields = await inPage(tab, readPage); } catch { /* not readable: the turn still runs */ }
  const res = await fetch(`${api.replace(/\/$/, '')}/api/flow/turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text, channel: 'side-panel', url: tab.url, pageFields, pinned: pageFields.length ? 'any-form' : undefined,
      profile: { readbackLang: $('lang').value },
    }),
  }).catch(() => null);
  if (!res || !res.ok) { $('status').textContent = `Could not reach ${api}.`; return; }
  const turn = await res.json();
  pending = turn.status === 'ready' ? { turn, tab } : null;
  $('readback').hidden = false;
  $('said').textContent = turn.say;
  $('answer').hidden = !pending;
  $('status').textContent = turn.status === 'ask' ? 'Answer in the box; add it to what you said.' : '';
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(turn.say), { lang: { ta: 'ta-IN', hi: 'hi-IN' }[turn.sayLang] || 'en-IN' }));
}

async function yes() {
  if (!pending) return;
  const n = await inPage(pending.tab, fillPage, [pending.turn.values]);
  $('status').textContent = `Filled ${n} boxes. Check them, then press Submit yourself.`;
  $('answer').hidden = true;
  $('say').value = '';
  pending = null;
}

$('send').addEventListener('click', send);
$('say').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
$('yes').addEventListener('click', yes);
$('no').addEventListener('click', () => { pending = null; $('readback').hidden = true; $('status').textContent = 'Not filled. Say it again.'; });
$('lang').addEventListener('change', () => chrome.storage.local.set({ lang: $('lang').value }));
$('api').addEventListener('change', () => chrome.storage.local.set({ api: $('api').value || DEFAULT_API }));
chrome.tabs.onActivated.addListener(countBoxes);
chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === 'complete') countBoxes(); });
settings().then(countBoxes);
