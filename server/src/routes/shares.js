const router = require('express').Router();
const { createHash, randomBytes } = require('node:crypto');
const Share = require('../models/Share');
const File = require('../models/File');
const User = require('../models/User');
const { id } = require('../utils/validation');
const { problem } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { hashPassword, comparePassword } = require('../utils/hash');
const { download, disposition } = require('../services/download');
const storage = require('../services/storage/storageService');
const digest = (token) => createHash('sha256').update(token).digest('hex');
const denied = () => problem(404, 'This link is unavailable or the password is incorrect.');
router.use(require('../middleware/rateLimiter').shareLimiter);
router.post('/open', async ({ body }, res) => {
  const { token, password = '', action } = body;
  if (
    typeof token !== 'string' ||
    token.length !== 43 ||
    typeof password !== 'string' ||
    !['view', 'download'].includes(action)
  )
    throw denied();
  const link = await Share.findOne({ tokenHash: digest(token), expires: { $gt: new Date() } });
  if (!link || (link.passwordHash && !(await comparePassword(password, link.passwordHash))))
    throw denied();
  const file = await File.findOne({
    _id: link.fileId,
    userId: link.userId,
    deletedAt: null,
    deleting: null,
  });
  if (
    !file ||
    !(await User.exists({ _id: link.userId, accountStatus: 'active', deletingAccount: { $ne: true } }))
  )
    throw denied();
  const result = await Share.updateOne(
    { _id: link._id, expires: { $gt: new Date() } },
    { $inc: { [action === 'view' ? 'views' : 'downloads']: 1 } }
  );
  if (!result.matchedCount) throw denied();
  if (action === 'view') return sendSuccess(res, { name: file.originalName, size: file.size });
  if (storage.getDownloadUrl)
    return sendSuccess(res, {
      url: await storage.getDownloadUrl(
        file.storageKey,
        disposition(file.originalName, false),
        'application/octet-stream'
      ),
    });
  return download(res, file, false);
});
router.use(require('../middleware/authMiddleware').authenticateUser);
router.get('/', async ({ user, query }, res) =>
  sendSuccess(
    res,
    await Share.find({
      userId: user._id,
      fileId: id(query.fileId),
      expires: { $gt: new Date() },
    }).select('views downloads expires')
  )
);
router.post('/', async ({ user, body }, res) => {
  const { fileId, hours, password = '' } = body;
  if (
    ![1, 24, 168].includes(hours) ||
    typeof password !== 'string' ||
    (password && password.length < 8) ||
    Buffer.byteLength(password) > 72
  )
    throw problem(400, 'Choose an expiry and use at least 8 characters for a password.');
  if (!(await File.exists({ _id: id(fileId), userId: user._id, deletedAt: null, deleting: null })))
    throw denied();
  const token = randomBytes(32).toString('base64url');
  const passwordHash = password ? await hashPassword(password) : undefined;
  await require('../services/folders').locked(user._id, async () => {
    if (!(await File.exists({ _id: fileId, userId: user._id, deletedAt: null, deleting: null })))
      throw denied();
    await Share.create({
      userId: user._id,
      fileId,
      tokenHash: digest(token),
      passwordHash,
      expires: new Date(Date.now() + hours * 3600000),
    });
  });
  sendSuccess(res, { token }, 'Link created', 201);
});
router.delete('/:id', async ({ user, params }, res) => {
  if (!(await Share.findOneAndDelete({ _id: id(params.id), userId: user._id }))) throw denied();
  sendSuccess(res);
});
module.exports = router;
