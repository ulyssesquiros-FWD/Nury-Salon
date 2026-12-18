const fs = require('fs');
const path = require('path');
const { Router } = require('express');
const multer = require('multer');
const env = require('../config/env');
const expenseController = require('../controllers/expense.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { AppError } = require('../middleware/error.middleware');
const {
  createExpenseSchema,
  updateExpenseSchema,
  payExpenseSchema,
} = require('../validators/expense.validator');

const RECEIPTS_DIR = path.resolve(env.UPLOADS_DIR, 'receipts');
fs.mkdirSync(RECEIPTS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, RECEIPTS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `receipt-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext) || !ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      return cb(new AppError('Solo se permiten comprobantes JPG, PNG, WEBP o PDF.', 400));
    }
    return cb(null, true);
  },
});

const router = Router();

router.use(authenticate);
router.get('/', expenseController.index);
router.get('/:id', expenseController.show);
router.post('/', validate(createExpenseSchema), expenseController.create);
router.put('/:id', validate(updateExpenseSchema), expenseController.update);
router.patch('/:id/pay', validate(payExpenseSchema), expenseController.pay);
router.post('/:id/receipt', upload.single('receipt'), expenseController.uploadReceipt);
router.get('/:id/receipt', expenseController.downloadReceipt);
router.delete('/:id', requireRole('admin'), expenseController.remove);

module.exports = router;
