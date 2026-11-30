const { llmConfigured } = require('../src/understand');

module.exports = (req, res) => res.status(200).json({ ai: llmConfigured(), version: '0.1.0' });
