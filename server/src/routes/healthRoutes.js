const router = require('express').Router();
const mongoose = require('mongoose');
const config = require('../config/env');
const storage = require('../services/storage/storageService');
router.get('/', async (req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const storageReady = await storage.ready().catch(() => false);
  const success = database === 'connected' && storageReady;
  res
    .status(success ? 200 : 503)
    .json({
      success,
      data: {
        service: 'CloudVault API',
        status: success ? 'online' : 'unavailable',
        database,
        storageProvider: config.storageProvider,
        storageReady,
        limits: {
          maxFileSizeMiB: config.maxFileSize / 1048576,
          defaultQuotaMiB: config.defaultStorageLimit / 1048576,
        },
      },
    });
});
module.exports = router;
