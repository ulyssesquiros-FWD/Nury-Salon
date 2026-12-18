const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const expenseService = require('../services/expense.service');
const { AppError } = require('../middleware/error.middleware');

const RECEIPTS_DIR = path.resolve(env.UPLOADS_DIR, 'receipts');

async function index(req, res, next) {
  try {
    const result = await expenseService.listExpenses({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      category: req.query.category,
      supplierId: req.query.supplierId,
      paymentStatus: req.query.paymentStatus,
      search: req.query.search,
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
    const expense = await expenseService.getExpenseById(req.params.id);
    res.json({ ok: true, expense });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const expense = await expenseService.createExpense(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message: 'Gasto registrado correctamente.',
      expense,
    });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const expense = await expenseService.updateExpense(
      req.params.id,
      req.body,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Gasto actualizado correctamente.',
      expense,
    });
  } catch (err) {
    next(err);
  }
}

async function pay(req, res, next) {
  try {
    const expense = await expenseService.payExpense(req.params.id, req.body, req.user.id, req.ip);
    res.json({
      ok: true,
      message:
        expense.paymentStatus === 'paid'
          ? 'Pago del gasto confirmado.'
          : 'Abono registrado al gasto.',
      expense,
    });
  } catch (err) {
    next(err);
  }
}

async function uploadReceipt(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Selecciona una imagen o PDF del comprobante.', 400);
    }
    const expense = await expenseService.attachReceipt(
      req.params.id,
      req.file,
      req.user.id,
      req.ip
    );
    res.json({
      ok: true,
      message: 'Comprobante adjuntado de forma segura.',
      expense,
    });
  } catch (err) {
    next(err);
  }
}

async function downloadReceipt(req, res, next) {
  try {
    const expense = await expenseService.getExpenseById(req.params.id);
    if (!expense.receiptUrl) {
      throw new AppError('Este gasto no tiene un comprobante adjunto.', 404);
    }
    const safeName = path.basename(expense.receiptUrl);
    const fullPath = path.join(RECEIPTS_DIR, safeName);
    if (!fullPath.startsWith(RECEIPTS_DIR) || !fs.existsSync(fullPath)) {
      throw new AppError('El archivo del comprobante no fue encontrado.', 404);
    }
    res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    await expenseService.softDeleteExpense(req.params.id, req.user.id, req.ip);
    res.json({
      ok: true,
      message: 'Gasto anulado conservando historial de auditoría.',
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
  pay,
  uploadReceipt,
  downloadReceipt,
  remove,
};
