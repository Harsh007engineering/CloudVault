const File = require('../models/File');
const User = require('../models/User');
const Upload = require('../models/Upload');
const storage = require('./storage/storageService');
const { locked } = require('./folders');
const { defer } = require('./objects');
async function total(Model, userId) {
  return (
    (
      await Model.aggregate([{ $match: { userId } }, { $group: { _id: null, size: { $sum: '$size' } } }])
    )[0]?.size || 0
  );
}
module.exports = async function reconcile(repair) {
  let mismatches = 0,
    orphans = 0;
  for await (const { _id } of User.find({ deletingAccount: { $ne: true } })
    .select('_id')
    .cursor()) {
    const changed = await locked(_id, async () => {
      const bytes = (await total(File, _id)) + (await total(Upload, _id));
      const user = await User.findById(_id);
      if (user.storageUsed === bytes) return false;
      if (repair) await User.updateOne({ _id }, { storageUsed: bytes });
      return true;
    });
    if (changed) mismatches++;
  }
  if (storage.list) {
    let token;
    do {
      const page = await storage.list(token);
      for (const obj of page.Contents || []) {
        if (
          obj.LastModified > Date.now() - 86400000 ||
          !/^users\/[a-f\d]{24}\/[\da-f-]{36}\.[a-z0-9]+$/i.test(obj.Key)
        )
          continue;
        if (
          (await File.exists({ storageKey: obj.Key })) ||
          (await Upload.exists({ $or: [{ storageKey: obj.Key }, { finalKey: obj.Key }] }))
        )
          continue;
        orphans++;
        if (repair) await defer(obj.Key);
      }
      token = page.NextContinuationToken;
    } while (token);
  }
  return { mismatches, orphans, repair };
};
