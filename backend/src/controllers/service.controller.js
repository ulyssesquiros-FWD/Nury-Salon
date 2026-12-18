const serviceCatalog = require('../services/service.service');

async function categories(req, res, next) {
  try {
    const items = await serviceCatalog.listCategories();
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    const category = await serviceCatalog.createCategory(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Categoría creada correctamente.',
      category,
    });
  } catch (err) {
    next(err);
  }
}

async function index(req, res, next) {
  try {
    const items = await serviceCatalog.listServices({
      categoryId: req.query.categoryId,
      includeInactive: req.query.includeInactive === 'true',
      search: req.query.search,
    });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const service = await serviceCatalog.createService(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Servicio guardado en el catálogo.',
      service,
    });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const service = await serviceCatalog.updateService(
      req.params.id,
      req.body,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Servicio actualizado correctamente.',
      service,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleStatus(req, res, next) {
  try {
    const service = await serviceCatalog.setServiceStatus(
      req.params.id,
      req.body.isActive,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: service.isActive ? 'Servicio activado.' : 'Servicio desactivado.',
      service,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  categories,
  createCategory,
  index,
  create,
  update,
  toggleStatus,
};
