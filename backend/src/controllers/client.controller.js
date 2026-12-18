const clientService = require('../services/client.service');

async function index(req, res, next) {
  try {
    const result = await clientService.listClients({
      search: req.query.search,
      includeInactive: req.query.includeInactive === 'true',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

async function show(req, res, next) {
  try {
    const profile = await clientService.getClientProfile(req.params.id);
    res.json({ ok: true, ...profile });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const client = await clientService.createClient(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Clienta registrada correctamente.',
      client,
    });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const client = await clientService.updateClient(req.params.id, req.body, req.user.id, req.ip);
    res.json({
      ok: true,
      message: 'Datos de la clienta actualizados.',
      client,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleStatus(req, res, next) {
  try {
    const client = await clientService.setClientStatus(
      req.params.id,
      req.body.isActive,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: client.isActive ? 'Clienta activada.' : 'Clienta desactivada (historial conservado).',
      client,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  index,
  show,
  create,
  update,
  toggleStatus,
};
