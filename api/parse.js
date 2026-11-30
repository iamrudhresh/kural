// Vercel serverless version of /api/parse.
const { understand } = require('../src/understand');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Send JSON' }); } }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(await understand(body || {}));
};
