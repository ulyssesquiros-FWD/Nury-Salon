const { aiService } = require('../services/ai/ai.service');

async function getDailySummary(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const result = await aiService.getDailySummary(req.user, { forceRefresh });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function getTomorrowSummary(req, res, next) {
  try {
    const forceRefresh = req.query.refresh === 'true';
    const result = await aiService.getTomorrowSummary(req.user, { forceRefresh });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function chat(req, res, next) {
  try {
    const result = await aiService.chat(req.user, req.body);
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function history(req, res, next) {
  try {
    const items = await aiService.getHistory(req.user, { limit: req.query.limit });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDailySummary,
  getTomorrowSummary,
  chat,
  history,
};
