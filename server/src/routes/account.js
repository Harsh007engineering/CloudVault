const router = require('express').Router();
const mongoose = require('mongoose');
const User = require('../models/User');
const File = require('../models/File');
const Folder = require('../models/Folder');
const Share = require('../models/Share');
const Upload = require('../models/Upload');
const { abort } = require('../services/uploads');
const { purge } = require('../services/objects');
const { sendSuccess } = require('../utils/response');
const { problem } = require('../middleware/errorHandler');
const { comparePassword } = require('../utils/hash');
const sessions = () => mongoose.connection.collection('sessions');
router.use(require('../middleware/authMiddleware').authenticateUser);
router.get('/sessions', async (req, res) => {
  const rows = await sessions()
    .find({
      'session.userId': String(req.user._id),
      'session.version': req.user.sessionVersion,
      expires: { $gt: new Date() },
    })
    .toArray();
  sendSuccess(
    res,
    rows.map((row) => ({
      current: req.sessionID === row._id,
      device: row.session.device || 'Browser',
      expires: row.expires,
    }))
  );
});
router.delete('/sessions', async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $inc: { sessionVersion: 1 } },
    { returnDocument: 'after' }
  );
  req.session.version = user.sessionVersion;
  await sessions().deleteMany({ 'session.userId': String(user._id), _id: { $ne: req.sessionID } });
  sendSuccess(res);
});
router.get('/export', async ({ user }, res) => {
  const userId = user._id;
  const files = await File.find({ userId, deleting: null }).select('-storageKey');
  const folders = await Folder.find({ userId });
  sendSuccess(res, { user: user.toJSON(), files, folders });
});
router.delete('/', require('../middleware/rateLimiter').authLimiter, async (req, res) => {
  const userId = req.user._id;
  if (
    typeof req.body.password !== 'string' ||
    !(await comparePassword(req.body.password, req.user.passwordHash))
  )
    throw problem(403, 'Verify your password.');
  await User.updateOne({ _id: userId }, { deletingAccount: true });
  await Share.deleteMany({ userId });
  for (const row of await Upload.find({ userId })) await abort(userId, String(row._id), row.state);
  for (const file of await File.find({ userId })) await purge(userId, { _id: file._id });
  await Folder.deleteMany({ userId });
  await sessions().deleteMany({ 'session.userId': String(userId) });
  await User.deleteOne({ _id: userId });
  await new Promise((resolve, reject) => req.session.destroy((e) => (e ? reject(e) : resolve())));
  res.clearCookie('cv.sid').set('Clear-Site-Data', '"cache", "cookies", "storage"');
  sendSuccess(res);
});
module.exports = router;
