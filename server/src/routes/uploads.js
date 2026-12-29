const router = require('express').Router();
const uploads = require('../services/uploads');
const storage = require('../services/storage/storageService');
const Upload = require('../models/Upload');
const { sendSuccess } = require('../utils/response');
const { problem } = require('../middleware/errorHandler');
const { id } = require('../utils/validation');
router.post('/', require('../middleware/rateLimiter').uploadLimiter, async (req, res) =>
  sendSuccess(res, await uploads.begin(req.user._id, req.body), 'Upload reserved', 201)
);
if (storage.put)
  router.put('/:id/body', async (req, res) => {
    const row = await Upload.findOne({
      _id: id(req.params.id),
      userId: req.user._id,
      state: 'pending',
      expires: { $gt: new Date() },
    });
    if (
      !row ||
      Number(req.get('content-length')) !== row.size ||
      req.get('content-type') !== row.mimeType
    )
      throw problem(400, 'Invalid local upload.');
    await storage.put(row.storageKey, req);
    sendSuccess(res);
  });
router.post('/:id/complete', async (req, res) =>
  sendSuccess(res, await uploads.complete(req.user._id, req.params.id), 'Upload verified', 201)
);
router.delete('/:id', async (req, res) =>
  sendSuccess(res, { cancelled: await uploads.abort(req.user._id, req.params.id) })
);
module.exports = router;
