const mongoose = require('mongoose');
const File = require('../models/File');
const User = require('../models/User');
const storage = require('./storage/storageService');
const transaction = require('./transactions');
const { problem } = require('../middleware/errorHandler');
const Garbage = mongoose.model(
  'Garbage',
  new mongoose.Schema({ _id: String, after: { type: Date, index: true } })
);
async function defer(key, after = new Date()) {
  await Garbage.updateOne({ _id: key }, { $set: { after } }, { upsert: true });
}
async function remove(key) {
  if (!(await storage.delete(key))) throw problem(502, 'Object deletion failed. Please retry.');
}
async function sweep() {
  for (const row of await Garbage.find({ after: { $lte: new Date() } }).limit(50)) {
    await remove(row._id);
    await row.deleteOne();
  }
}
// The lock stops restore or replacement while storage is being deleted.
// Stale locks may be reclaimed after a crash. Deletion and accounting are idempotent.
async function purge(userId, filter) {
  const file = await File.findOneAndUpdate(
    {
      ...filter,
      userId,
      $or: [{ deleting: null }, { deleting: { $lt: new Date(Date.now() - 300000) } }],
    },
    { deleting: new Date() },
    { returnDocument: 'after' }
  );
  if (!file) throw problem(404, 'File unavailable.');
  try {
    await remove(file.storageKey);
  } catch (err) {
    await File.updateOne({ _id: file._id, deleting: file.deleting }, { $unset: { deleting: 1 } });
    throw err;
  }
  await transaction(async () => {
    const deleted = await File.findOneAndDelete({ _id: file._id, userId, storageKey: file.storageKey });
    if (deleted) await require('../models/Share').deleteMany({ fileId: file._id });
    if (deleted) await User.updateOne({ _id: userId }, { $inc: { storageUsed: -file.size } });
  });
  return file._id;
}
module.exports = { sweep, purge, defer, remove, Garbage };
