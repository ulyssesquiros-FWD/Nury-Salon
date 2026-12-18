const transactionService = require('../services/transaction.service');

async function index(req, res, next) {
  try {
    const result = await transactionService.listTransactions({
      status: req.query.status,
      pendingOnly: req.query.pendingOnly === 'true',
      clientId: req.query.clientId,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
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
    const transaction = await transactionService.getTransactionById(req.params.id);
    res.json({ ok: true, transaction });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const transaction = await transactionService.createTransaction(
      req.body,
      req.user.id,
      req.ip
    );
    res.status(201).json({
      ok: true,
      message:
        Number(transaction.balanceDue) === 0
          ? 'Servicio registrado y pagado en su totalidad.'
          : 'Servicio registrado con saldo pendiente.',
      transaction,
    });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    await transactionService.softDeleteTransaction(req.params.id, req.user.id, req.ip);
    res.json({
      ok: true,
      message: 'Registro anulado correctamente conservando el historial de auditoría.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  index,
  show,
  create,
  remove,
};
