const transactionService = require('../services/transaction.service');

async function index(req, res, next) {
  try {
    const result = await transactionService.listPayments({
      clientId: req.query.clientId,
      transactionId: req.query.transactionId,
      paymentMethod: req.query.paymentMethod,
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

async function create(req, res, next) {
  try {
    const result = await transactionService.registerPayment(req.body, req.user.id, req.ip);
    res.status(201).json({
      ok: true,
      message:
        Number(result.transaction.balanceDue) === 0
          ? 'Pago registrado. La cuenta quedó saldada.'
          : 'Abono registrado correctamente.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  index,
  create,
};
