const express = require('express');
const fileController = require('../controllers/fileController');
const { authenticateUser, checkForcePasswordChange } = require('../middleware/authMiddleware');

const router = express.Router();

// All file endpoints require an authenticated session and no pending password change
router.use(authenticateUser);
router.use(checkForcePasswordChange);

// File management routes
router.use('/uploads', require('./uploads'));
router.post('/batch-delete', fileController.batchDelete);
router.get('/stats', fileController.getStorageStats);
router.get('/', fileController.getFiles);
const { sendSuccess } = require('../utils/response');
const trash = require('../services/trash');
router.post('/:id/restore', async (req, res) =>
  sendSuccess(res, await trash.restore(req.user._id, require('../utils/validation').id(req.params.id)))
);
router.delete('/trash', async (req, res) => sendSuccess(res, await trash.empty(req.user._id)));
router.get('/:id', fileController.getFile);
router.get('/:id/download', fileController.downloadFile);
router.patch('/:id/star', fileController.toggleStar);
router.patch('/:id', fileController.renameFile);
router.delete('/:id', fileController.deleteFile);

module.exports = router;
