const { randomUUID } = require('node:crypto');
const path = require('node:path');
const User = require('../models/User');
const File = require('../models/File');
const Upload = require('../models/Upload');
const storage = require('./storage/storageService');
const transaction = require('./transactions');
const { storageProvider } = require('../config/env');
const { problem } = require('../middleware/errorHandler');
const { name, id } = require('../utils/validation');
const { validate, validBytes } = require('../utils/fileValidator');
const { defer, remove } = require('./objects');
const active = { deletedAt: null, deleting: null };
async function abort(userId, uploadId, state = 'pending') {
  const row = await transaction(async () => {
    const row = await Upload.findOneAndDelete({ _id: id(uploadId), userId, state });
    if (!row) return null;
    await User.updateOne({ _id: userId }, { $inc: { storageUsed: -row.size } });
    await defer(row.storageKey, new Date(Date.now() + 900000));
    await defer(row.finalKey);
    return row;
  });
  if (row) {
    // Durable cleanup remains queued even if a late PUT races the abort.
    await Promise.allSettled([remove(row.storageKey), remove(row.finalKey)]);
  }
  return !!row;
}
async function expire(userId) {
  const expired = await Upload.find({
    ...(userId ? { userId } : {}),
    expires: { $lte: new Date() },
  }).limit(40);
  for (const row of expired) await abort(row.userId, String(row._id), row.state);
}
async function available(userId, folderId, originalName, mode) {
  const filter = { userId, folderId, ...active };
  const old = await File.findOne({ ...filter, originalName });
  if (!old) return { originalName };
  if (mode === 'replace') return { originalName, replaceId: old._id };
  if (mode !== 'keep') throw problem(409, 'A file with this name already exists.');
  const { name: stem, ext } = path.parse(originalName);
  for (let n = 2; n <= 100; n++) {
    const candidate = stem.slice(0, 185) + ' (' + n + ')' + ext;
    if (!(await File.exists({ ...filter, originalName: candidate }))) return { originalName: candidate };
  }
  throw problem(409, 'Choose a different filename.');
}
async function begin(userId, body) {
  const originalName = name(body.name);
  if (body.mode !== undefined && !['keep', 'replace', 'ask'].includes(body.mode))
    throw problem(400, 'Unknown conflict action.');
  const { size, mode } = body;
  const { ext, mimeType } = validate(originalName, body.type, size);
  const folderId = body.folderId ? id(body.folderId) : null;
  const key = () => 'users/' + userId + '/' + randomUUID() + ext;
  await expire(userId);
  const row = await transaction(async () => {
    const user = await User.findOneAndUpdate(
      {
        _id: userId,
        accountStatus: 'active',
        deletingAccount: { $ne: true },
        $expr: { $lte: [{ $add: ['$storageUsed', size] }, '$storageLimit'] },
      },
      { $inc: { storageUsed: size } }
    );
    if (!user)
      throw problem(409, 'Insufficient available storage. Empty Trash or choose a smaller file.');
    await require('./folders').parent(userId, folderId);
    const choice = await available(userId, folderId, originalName, mode);
    return Upload.create({
      userId,
      ...choice,
      folderId,
      size,
      mimeType,
      storageKey: key(),
      finalKey: key(),
      state: 'pending',
      expires: new Date(Date.now() + 600000),
    });
  });
  const uploadId = String(row._id);
  try {
    const url = storage.signUpload
      ? await storage.signUpload(row)
      : '/api/files/uploads/' + uploadId + '/body';
    return { uploadId, url, mimeType, expires: row.expires };
  } catch (err) {
    await abort(userId, uploadId);
    throw err;
  }
}
async function complete(userId, uploadId) {
  const row = await Upload.findOneAndUpdate(
    { _id: id(uploadId), userId, state: 'pending', expires: { $gt: new Date() } },
    { state: 'verifying', expires: new Date(Date.now() + 300000) },
    { returnDocument: 'after' }
  );
  if (!row) throw problem(409, 'Transfer expired or already completed.');
  const { storageKey, finalKey, size, mimeType, folderId, originalName, replaceId } = row;
  try {
    const { ContentLength, ContentType, ETag } = await storage.head(storageKey, mimeType);
    if (
      ContentLength !== size ||
      ContentType !== mimeType ||
      !validBytes(originalName, await storage.sample(storageKey, ETag))
    )
      throw problem(422, 'Object metadata or content does not match the file.');
    await storage.promote(storageKey, finalKey, ETag, mimeType);
    const copy = await storage.head(finalKey, mimeType);
    if (
      copy.ContentLength !== size ||
      copy.ContentType !== mimeType ||
      (ETag && copy.ETag !== ETag) ||
      (storageProvider === 'b2' && !validBytes(originalName, await storage.sample(finalKey, copy.ETag)))
    )
      throw problem(422, 'Object changed during verification.');
    const result = await transaction(async () => {
      if (!(await Upload.findOneAndDelete({ _id: row._id, state: 'verifying' })))
        throw problem(409, 'Upload cancelled.');
      const user = await User.findOneAndUpdate(
        { _id: userId, accountStatus: 'active', deletingAccount: { $ne: true } },
        { $inc: { revision: 1 } },
        { returnDocument: 'after' }
      );
      if (!user || user.storageUsed > user.storageLimit)
        throw problem(409, 'Account unavailable or quota exceeded.');
      await require('./folders').parent(userId, folderId);
      const old = await File.findOne({ userId, folderId, originalName, ...active });
      if (String(old?._id || '') !== String(replaceId || ''))
        throw problem(409, 'Destination changed. Retry with a new name.');
      if (old) {
        await require('../models/Share').deleteMany({ fileId: old._id });
        await old.deleteOne();
        await defer(old.storageKey);
        user.storageUsed -= old.size;
        await user.save();
      }
      const file = await File.create({
        userId,
        folderId,
        originalName,
        mimeType,
        size,
        storageKey: finalKey,
        isStarred: !!old?.isStarred,
      });
      await defer(storageKey, new Date(Date.now() + 900000));
      return { file, storageUsed: user.storageUsed, storageLimit: user.storageLimit };
    });
    await remove(storageKey).catch(() => {}); // also scheduled above
    return result;
  } catch (err) {
    await abort(userId, uploadId, 'verifying');
    throw err;
  }
}
module.exports = { begin, complete, abort, expire, available };
