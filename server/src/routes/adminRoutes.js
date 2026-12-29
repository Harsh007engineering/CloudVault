const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticateUser, requireAdmin } = require('../middleware/authMiddleware');

const router = express.Router();

// Require both authentication and admin role
router.use(authenticateUser);
router.use(requireAdmin);

const Event = require('../models/Event');
const { sendSuccess } = require('../utils/response');
router.get('/events', async (req, res) =>
  sendSuccess(res, await Event.find().sort({ at: -1 }).limit(40))
);
router.post('/reconcile', async (req, res) =>
  sendSuccess(res, await require('../services/reconcile')(req.body?.repair === true))
);
router.post('/maintenance', async (req, res) =>
  sendSuccess(res, await require('../services/trash').maintain())
);
router.get('/metrics', adminController.getMetrics);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);
router.patch('/users/:id/quota', adminController.updateUserQuota);
router.post('/users/:id/recovery', adminController.generateTemporaryPassword);

module.exports = router;
