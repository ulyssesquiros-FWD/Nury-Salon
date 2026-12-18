const { Router } = require('express');
const serviceController = require('../controllers/service.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createCategorySchema,
  createServiceSchema,
  updateServiceSchema,
  toggleServiceStatusSchema,
} = require('../validators/service.validator');

const router = Router();

router.use(authenticate);
router.get('/categories', serviceController.categories);
router.post(
  '/categories',
  requireRole('admin'),
  validate(createCategorySchema),
  serviceController.createCategory
);

router.get('/', serviceController.index);
router.post('/', validate(createServiceSchema), serviceController.create);
router.put('/:id', validate(updateServiceSchema), serviceController.update);
router.patch('/:id/status', validate(toggleServiceStatusSchema), serviceController.toggleStatus);

module.exports = router;
