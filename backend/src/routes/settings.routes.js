const { Router } = require('express');
const settingsController = require('../controllers/settings.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { updateSettingsSchema } = require('../validators/settings.validator');

const router = Router();

router.use(authenticate);
router.get('/', settingsController.getSettings);
router.put(
  '/',
  requireRole('admin'),
  validate(updateSettingsSchema),
  settingsController.updateSettings
);

module.exports = router;
