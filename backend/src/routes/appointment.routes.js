const { Router } = require('express');
const appointmentController = require('../controllers/appointment.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createAppointmentSchema,
  updateAppointmentSchema,
  updateAppointmentStatusSchema,
} = require('../validators/appointment.validator');

const router = Router();

router.use(authenticate);
router.get('/', appointmentController.index);
router.get('/:id', appointmentController.show);
router.post('/', validate(createAppointmentSchema), appointmentController.create);
router.put('/:id', validate(updateAppointmentSchema), appointmentController.update);
router.patch(
  '/:id/status',
  validate(updateAppointmentStatusSchema),
  appointmentController.updateStatus
);

module.exports = router;
