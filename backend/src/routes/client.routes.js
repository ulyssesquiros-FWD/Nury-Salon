const { Router } = require('express');
const clientController = require('../controllers/client.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createClientSchema,
  updateClientSchema,
  toggleClientStatusSchema,
} = require('../validators/client.validator');

const router = Router();

router.use(authenticate);
router.get('/', clientController.index);
router.get('/:id', clientController.show);
router.post('/', validate(createClientSchema), clientController.create);
router.put('/:id', validate(updateClientSchema), clientController.update);
router.patch('/:id/status', validate(toggleClientStatusSchema), clientController.toggleStatus);

module.exports = router;
