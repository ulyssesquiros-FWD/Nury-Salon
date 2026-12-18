const { Router } = require('express');
const financeController = require('../controllers/finance.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = Router();

router.use(authenticate);
router.get('/overview', financeController.overview);
router.get('/reports', financeController.reports);
router.get('/export/excel', financeController.exportExcel);
router.get('/export/pdf', financeController.exportPdf);

module.exports = router;
