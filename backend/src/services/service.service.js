const { Op } = require('sequelize');
const { Service, ServiceCategory } = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { roundMoney } = require('../utils/money');

async function listCategories() {
  return ServiceCategory.findAll({
    where: { isActive: true },
    order: [
      ['sortOrder', 'ASC'],
      ['name', 'ASC'],
    ],
  });
}

async function createCategory(data, userId, ipAddress = null) {
  const existing = await ServiceCategory.findOne({ where: { name: data.name } });
  if (existing) {
    throw new AppError(`Ya existe una categoría llamada "${data.name}".`, 409);
  }

  const category = await ServiceCategory.create({
    name: data.name,
    description: data.description || null,
    sortOrder: data.sortOrder ?? 0,
    isActive: true,
  });

  await logActivity({
    userId,
    action: 'CATEGORY_CREATED',
    entityType: 'service_categories',
    entityId: category.id,
    description: `Se creó la categoría "${category.name}".`,
    ipAddress,
  });

  return category;
}

async function listServices({ categoryId, includeInactive = false, search = '' }) {
  const where = {};
  if (!includeInactive) {
    where.isActive = true;
  }
  if (categoryId) {
    where.categoryId = Number(categoryId);
  }
  const term = String(search || '').trim();
  if (term) {
    where.name = { [Op.like]: `%${term}%` };
  }

  return Service.findAll({
    where,
    include: [
      {
        model: ServiceCategory,
        as: 'category',
        attributes: ['id', 'name'],
      },
    ],
    order: [
      ['isActive', 'DESC'],
      ['name', 'ASC'],
    ],
  });
}

async function createService(data, userId, ipAddress = null) {
  const category = await ServiceCategory.findByPk(data.categoryId);
  if (!category) {
    throw new AppError('La categoría seleccionada no existe.', 404);
  }

  const service = await Service.create({
    categoryId: data.categoryId,
    name: data.name,
    description: data.description ?? null,
    defaultPrice: roundMoney(data.defaultPrice),
    estimatedDurationMin: data.estimatedDurationMin,
    isActive: data.isActive ?? true,
  });

  await logActivity({
    userId,
    action: 'SERVICE_CREATED',
    entityType: 'services',
    entityId: service.id,
    description: `Se creó el servicio "${service.name}" (₡${service.defaultPrice}).`,
    ipAddress,
  });

  return Service.findByPk(service.id, {
    include: [{ model: ServiceCategory, as: 'category', attributes: ['id', 'name'] }],
  });
}

async function updateService(serviceId, data, userId, ipAddress = null) {
  const service = await Service.findByPk(serviceId);
  if (!service) {
    throw new AppError('Servicio no encontrado.', 404);
  }

  if (data.categoryId !== undefined) {
    const category = await ServiceCategory.findByPk(data.categoryId);
    if (!category) {
      throw new AppError('La categoría seleccionada no existe.', 404);
    }
  }

  const payload = { ...data };
  if (payload.defaultPrice !== undefined) {
    payload.defaultPrice = roundMoney(payload.defaultPrice);
  }

  await service.update(payload);

  await logActivity({
    userId,
    action: 'SERVICE_UPDATED',
    entityType: 'services',
    entityId: service.id,
    description: `Se actualizó el servicio "${service.name}".`,
    metadata: { updatedFields: Object.keys(data) },
    ipAddress,
  });

  return Service.findByPk(service.id, {
    include: [{ model: ServiceCategory, as: 'category', attributes: ['id', 'name'] }],
  });
}

async function setServiceStatus(serviceId, isActive, userId, ipAddress = null) {
  const service = await Service.findByPk(serviceId);
  if (!service) {
    throw new AppError('Servicio no encontrado.', 404);
  }

  await service.update({ isActive });

  await logActivity({
    userId,
    action: isActive ? 'SERVICE_ACTIVATED' : 'SERVICE_DEACTIVATED',
    entityType: 'services',
    entityId: service.id,
    description: `Se ${isActive ? 'activó' : 'desactivó'} el servicio "${service.name}".`,
    ipAddress,
  });

  return Service.findByPk(service.id, {
    include: [{ model: ServiceCategory, as: 'category', attributes: ['id', 'name'] }],
  });
}

module.exports = {
  listCategories,
  createCategory,
  listServices,
  createService,
  updateService,
  setServiceStatus,
};
