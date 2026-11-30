// Shared request logic for /api/parse, used by server.js (Docker) and api/parse.js (Vercel).
'use strict';

const { parse, warnings } = require('./parser');
const { understandWithLLM, llmConfigured } = require('./llm');

async function understand(body = {}) {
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
  return { ...result, engine, warnings: warnings(result, job, due) };
}

module.exports = { understand, llmConfigured };
