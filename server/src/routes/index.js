const express = require('express');

const authRoutes = require('./authRoutes');
const fileRoutes = require('./fileRoutes');
const adminRoutes = require('./adminRoutes');

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'CloudVault API is running',
    version: '1.0.0',
    documentation: '/api/health',
  });
});

router.use(async (req, res, next) => {
  const action = req.path.replace(/[a-f0-9]{24}/gi, ':id');
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    /^\/(auth|admin|account|shares)(\/(login|signup|logout|forgot-password|verify-recovery-code|reset-password|regenerate-recovery-codes|change-password|reconcile|maintenance|sessions|open|:id|users\/:id\/(quota|status|recovery)))?$/.test(
      action
    )
  ) {
    await require('../models/Event').create({
      actor: req.session?.userId,
      action: req.method + ' ' + action + ' requested',
    });
  }
  next();
});
router.use('/folders', require('./folders'));
router.use('/shares', require('./shares'));
router.use('/account', require('./account'));
router.get('/maintenance', async (req, res) => {
  if (!process.env.CRON_SECRET || req.get('Authorization') !== 'Bearer ' + process.env.CRON_SECRET)
    return res.sendStatus(401);
  res.json(await require('../services/trash').maintain());
});
router.use('/auth', authRoutes);
router.use('/files', fileRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
