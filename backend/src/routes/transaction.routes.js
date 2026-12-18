const { Router } = require('express');
const transactionController = require('../controllers/transaction.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { createTransactionSchema } = require('../validators/transaction.validator');

const router = Router();

router.use(authenticate);
router.get('/', transactionController.index);
router.get('/:id', transactionController.show);
router.post('/', validate(createTransactionSchema), transactionController.create);
router.delete('/:id', requireRole('admin'), transactionController.remove);

module.exports = router;
