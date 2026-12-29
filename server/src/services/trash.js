const File = require('../models/File');
const Share = require('../models/Share');
const { problem } = require('../middleware/errorHandler');
const { purge, sweep } = require('./objects');
const { available, expire } = require('./uploads');
const { locked } = require('./folders');
const retention = 30 * 86400000;
async function trash(userId, ids) {
  await locked(userId, async () => {
    const result = await File.updateMany(
      { userId, _id: { $in: ids }, deletedAt: null, deleting: null },
      { deletedAt: new Date() }
    );
    if (result.matchedCount !== ids.length) throw problem(404, 'File unavailable.');
    await Share.deleteMany({ userId, fileId: { $in: ids } });
  });
}
async function restore(userId, _id) {
  return locked(userId, async () => {
    const file = await File.findOne({
      userId,
      _id,
      deletedAt: { $gt: new Date(Date.now() - retention) },
      deleting: null,
    });
    if (!file) throw problem(404, 'This item has expired or is unavailable.');
    file.originalName = (await available(userId, file.folderId, file.originalName, 'keep')).originalName;
    file.deletedAt = null;
    return file.save();
  });
}
async function empty(userId, expired = false) {
  const filter = {
    ...(userId ? { userId } : {}),
    deletedAt: expired ? { $lte: new Date(Date.now() - retention) } : { $ne: null },
  };
  let count = 0;
  for (const f of await File.find(filter).limit(expired ? 100 : 500)) {
    await purge(f.userId, { _id: f._id, deletedAt: f.deletedAt });
    count++;
  }
  return { count, remaining: await File.countDocuments(filter) };
}
async function maintain() {
  // Resume interrupted permanent deletes. The object may already be gone.
  for (const f of await File.find({ deleting: { $lt: new Date(Date.now() - 300000) } }).limit(25)) {
    await purge(f.userId, { _id: f._id, deleting: f.deleting });
  }
  await expire();
  await sweep();
  return empty(null, true);
}
module.exports = { restore, trash, empty, maintain };
