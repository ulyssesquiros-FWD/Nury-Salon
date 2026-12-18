const supplierService = require('../services/supplier.service');

async function index(req, res, next) {
  try {
    const items = await supplierService.listSuppliers({
      search: req.query.search,
      includeInactive: req.query.includeInactive === 'true',
    });
    res.json({ ok: true, items });
  } catch (err) {
    next(err);
  }
}

async function show(req, res, next) {
  try {
    const data = await supplierService.getSupplierHistory(req.params.id);
    res.json({ ok: true, ...data });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const supplier = await supplierService.createSupplier(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Proveedor registrado correctamente.',
      supplier,
    });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const supplier = await supplierService.updateSupplier(
      req.params.id,
      req.body,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Proveedor actualizado correctamente.',
      supplier,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleStatus(req, res, next) {
  try {
    const supplier = await supplierService.setSupplierStatus(
      req.params.id,
      req.body.isActive,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: supplier.isActive ? 'Proveedor activado.' : 'Proveedor desactivado.',
      supplier,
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
