const { Router } = require('express');
const { getSummary } = require('../controllers/dashboard.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = Router();

router.use(authenticate);
router.get('/summary', getSummary);

module.exports = router;
