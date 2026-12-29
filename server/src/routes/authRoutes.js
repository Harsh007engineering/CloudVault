const express = require('express');
const authController = require('../controllers/authController');
const { authenticateUser } = require('../middleware/authMiddleware');
const { authLimiter, recoveryLimiter } = require('../middleware/rateLimiter');

const router = express.Router();
const challenge = require('../middleware/turnstile');
router.use((req, res, next) => {
  if (req.body && Object.values(req.body).some((v) => typeof v !== 'string' || v.length > 2048))
    return res.status(400).json({ success: false, message: 'Invalid form.' });
  for (const field of ['password', 'newPassword'])
    if (req.body?.[field] && Buffer.byteLength(req.body[field]) > 72)
      return res.status(400).json({ success: false, message: 'Password exceeds 72 bytes.' });
  next();
});

// Public auth endpoints (Rate limited)
router.post('/signup', authLimiter, challenge, authController.signup);
router.post('/login', authLimiter, challenge, authController.login);
router.post('/logout', authController.logout);

// Recovery endpoints (Strict rate limiting)
router.post('/forgot-password', recoveryLimiter, challenge, authController.forgotPassword);
router.post('/verify-recovery-code', recoveryLimiter, challenge, authController.verifyRecoveryCode);
router.post('/reset-password', recoveryLimiter, challenge, authController.resetPassword);

// Authenticated session & account endpoints
router.get('/me', authenticateUser, authController.getMe);
router.post('/change-password', authenticateUser, authLimiter, authController.changePassword);
router.post(
  '/regenerate-recovery-codes',
  authenticateUser,
  authLimiter,
  authController.regenerateRecoveryCodes
);

module.exports = router;
