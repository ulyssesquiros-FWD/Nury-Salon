const { Op } = require('sequelize');
const { Supplier, Expense, ExpenseItem } = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('./audit.service');
const { roundMoney, addMoney } = require('../utils/money');

async function listSuppliers({ search = '', includeInactive = false }) {
  const where = {};
  if (!includeInactive) {
    where.isActive = true;
  }
  const term = String(search || '').trim();
  if (term) {
    where[Op.or] = [
      { name: { [Op.like]: `%${term}%` } },
      { phone: { [Op.like]: `%${term}%` } },
      { description: { [Op.like]: `%${term}%` } },
    ];
  }

  const suppliers = await Supplier.findAll({
    where,
    include: [
      {
        model: Expense,
        as: 'expenses',
        attributes: ['id', 'totalAmount', 'amountPaid', 'paymentStatus', 'purchaseDate'],
        required: false,
      },
    ],
    order: [
      ['isActive', 'DESC'],
      ['name', 'ASC'],
    ],
  });

  return suppliers.map((s) => {
    const list = s.expenses || [];
    const totalPurchased = list.reduce((acc, e) => addMoney(acc, e.totalAmount), 0);
    const totalPaid = list.reduce((acc, e) => addMoney(acc, e.amountPaid), 0);
    const plain = s.toJSON();
    delete plain.expenses;
    return {
      ...plain,
      stats: {
        purchasesCount: list.length,
        totalPurchased: roundMoney(totalPurchased),
        totalPaid: roundMoney(totalPaid),
        totalPending: roundMoney(totalPurchased - totalPaid),
      },
    };
  });
}

async function getSupplierHistory(supplierId) {
  const supplier = await Supplier.findByPk(supplierId);
  if (!supplier) {
    throw new AppError('Proveedor no encontrado.', 404);
  }

  const expenses = await Expense.findAll({
    where: { supplierId: supplier.id },
    include: [{ model: ExpenseItem, as: 'items' }],
    order: [
      ['purchaseDate', 'DESC'],
      ['id', 'DESC'],
    ],
  });

  const totalRegistered = expenses.reduce((acc, e) => addMoney(acc, e.totalAmount), 0);
  const totalPaid = expenses.reduce((acc, e) => addMoney(acc, e.amountPaid), 0);

  return {
    supplier,
    summary: {
      purchasesCount: expenses.length,
      totalRegistered: roundMoney(totalRegistered),
      totalPaid: roundMoney(totalPaid),
      totalPending: roundMoney(totalRegistered - totalPaid),
    },
    expenses,
  };
}

async function createSupplier(data, userId, ipAddress = null) {
  const existing = await Supplier.findOne({ where: { name: data.name } });
  if (existing) {
    throw new AppError(`Ya existe un proveedor llamado "${existing.name}".`, 409);
  }

  const supplier = await Supplier.create({
    ...data,
    isActive: true,
  });

  await logActivity({
    userId,
    action: 'SUPPLIER_CREATED',
    entityType: 'suppliers',
    entityId: supplier.id,
    description: `Se registró el proveedor "${supplier.name}".`,
    ipAddress,
  });

  return supplier;
}

async function updateSupplier(id, data, userId, ipAddress = null) {
  const supplier = await Supplier.findByPk(id);
  if (!supplier) {
    throw new AppError('Proveedor no encontrado.', 404);
  }

  if (data.name && data.name !== supplier.name) {
    const dup = await Supplier.findOne({
      where: { name: data.name, id: { [Op.ne]: supplier.id } },
    });
    if (dup) {
      throw new AppError(`Ya existe otro proveedor llamado "${dup.name}".`, 409);
    }
  }

  await supplier.update(data);

  await logActivity({
    userId,
    action: 'SUPPLIER_UPDATED',
    entityType: 'suppliers',
    entityId: supplier.id,
    description: `Se actualizó el proveedor "${supplier.name}".`,
    ipAddress,
  });

  return supplier;
}

async function setSupplierStatus(id, isActive, userId, ipAddress = null) {
  const supplier = await Supplier.findByPk(id);
  if (!supplier) {
    throw new AppError('Proveedor no encontrado.', 404);
  }

  await supplier.update({ isActive });

  await logActivity({
    userId,
    action: isActive ? 'SUPPLIER_ACTIVATED' : 'SUPPLIER_DEACTIVATED',
    entityType: 'suppliers',
    entityId: supplier.id,
    description: `Proveedor "${supplier.name}" marcado como ${isActive ? 'activo' : 'inactivo'}.`,
    ipAddress,
  });

  return supplier;
}

module.exports = {
  listSuppliers,
  getSupplierHistory,
  createSupplier,
  updateSupplier,
  setSupplierStatus,
};
