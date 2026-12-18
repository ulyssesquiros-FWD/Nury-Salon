const { Router } = require('express');
const supplierController = require('../controllers/supplier.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createSupplierSchema,
  updateSupplierSchema,
  toggleSupplierStatusSchema,
} = require('../validators/supplier.validator');

const router = Router();

router.use(authenticate);
router.get('/', supplierController.index);
router.get('/:id', supplierController.show);
router.post('/', validate(createSupplierSchema), supplierController.create);
router.put('/:id', validate(updateSupplierSchema), supplierController.update);
router.patch('/:id/status', validate(toggleSupplierStatusSchema), supplierController.toggleStatus);

module.exports = router;
