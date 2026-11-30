// Kural Saatchi — small Node server with no dependencies.
// Serves the web app and a /api/parse endpoint. Starts and works with no API keys.

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { parse, warnings } = require('./src/parser');
const { understandWithLLM, llmConfigured } = require('./src/llm');

loadDotEnv();

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

// Optional .env support without a library. The app runs fine without the file.
function loadDotEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req, limit = 50 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleParse(req, res) {
  let body;
  try {
    body = JSON.parse((await readBody(req)) || '{}');
  } catch {
    return sendJson(res, 400, { error: 'Send JSON: {"text": "..."}' });
  }
  const text = String(body.text || '').slice(0, 500);
  const context = { maistries: Array.isArray(body.maistries) ? body.maistries.slice(0, 50) : [] };

  // Built-in parser always runs. If an AI key is set and the parser is unsure,
  // ask the AI model; if that fails for any reason, keep the parser's answer.
  let result = parse(text, context);
  let engine = 'rules';
  if (result.intent === 'unknown' && llmConfigured()) {
    try {
      const ai = await understandWithLLM(text, body.lang);
      if (ai && ai.intent && ai.intent !== 'unknown') { result = { ...result, ...ai }; engine = 'ai'; }
    } catch (err) {
      console.warn('AI parse failed, using rules:', err.message);
    }
  }
  const job = body.job || null;
  const due = typeof body.due === 'number' ? body.due : undefined;
  sendJson(res, 200, { ...result, engine, warnings: warnings(result, job, due) });
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  // The shared ledger maths is served to the browser from src/.
  if (urlPath === '/ledger.js') return streamFile(res, path.join(__dirname, 'src', 'ledger.js'));
  const rel = urlPath === '/' ? '/index.html' : urlPath;
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return streamFile(res, path.join(PUBLIC_DIR, 'index.html'));
    streamFile(res, file);
  });
}

function streamFile(res, file) {
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/api/parse') return await handleParse(req, res);
    if (req.method === 'GET' && req.url === '/api/config') {
      return sendJson(res, 200, { ai: llmConfigured(), version: '0.1.0' });
    }
    if (req.method === 'GET' && req.url === '/api/health') return sendJson(res, 200, { ok: true });
    if (req.method === 'GET') return serveStatic(req, res);
    res.writeHead(405); res.end();
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: 'Server error' });
  }
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kural Saatchi running on http://localhost:${PORT}`);
    console.log(llmConfigured() ? 'AI parser: on' : 'AI parser: key not set, using built-in parser');
  });
}

module.exports = { server };
