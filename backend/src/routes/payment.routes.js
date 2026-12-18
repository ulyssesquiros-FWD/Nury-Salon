const { Router } = require('express');
const paymentController = require('../controllers/payment.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { createPaymentSchema } = require('../validators/transaction.validator');

const router = Router();

router.use(authenticate);
router.get('/', paymentController.index);
router.post('/', validate(createPaymentSchema), paymentController.create);

module.exports = router;
