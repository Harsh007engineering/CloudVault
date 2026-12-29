const router = require('express').Router();
const Folder = require('../models/Folder');
const File = require('../models/File');
const { id, name } = require('../utils/validation');
const { problem } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { parent, locked } = require('../services/folders');
const { available } = require('../services/uploads');
router.use(require('../middleware/authMiddleware').authenticateUser);
router.get('/', async ({ user }, res) =>
  sendSuccess(res, await Folder.find({ userId: user._id }).sort({ name: 1 }))
);
router.post('/', async ({ user: { _id: userId }, body }, res) => {
  const folder = await locked(userId, async () =>
    Folder.create({ userId, parentId: await parent(userId, body.parentId), name: name(body.name) })
  );
  sendSuccess(res, folder, 'Folder created', 201);
});
router.patch('/:id', async ({ user: { _id: userId }, body, params }, res) => {
  const result = await locked(userId, async () => {
    const folder = await Folder.findOne({ _id: id(params.id), userId });
    if (!folder) throw problem(404, 'Folder unavailable.');
    if (body.name !== undefined) folder.name = name(body.name);
    if (body.parentId !== undefined) {
      const dest = await parent(userId, body.parentId);
      let cursor = dest;
      while (cursor) {
        if (String(cursor) === params.id) throw problem(409, 'A folder cannot contain itself.');
        cursor = (await Folder.findOne({ _id: cursor, userId })).parentId;
      }
      folder.parentId = dest;
    }
    return folder.save();
  });
  sendSuccess(res, result);
});
router.delete('/:id', async ({ user: { _id: userId }, params, query }, res) => {
  await locked(userId, async () => {
    const folder = await Folder.findOne({ _id: id(params.id), userId });
    if (!folder) throw problem(404, 'Folder unavailable.');
    const children = { userId, parentId: folder._id };
    const contents = { userId, folderId: folder._id };
    if (query.merge === 'true') {
      // Merge one level. Abort atomically on colliding subfolders, preserve both files.
      await Folder.updateMany(children, { parentId: folder.parentId });
      for (const file of await File.find({ ...contents, deletedAt: null })) {
        file.originalName = (
          await available(userId, folder.parentId, file.originalName, 'keep')
        ).originalName;
        file.folderId = folder.parentId;
        await file.save();
      }
    } else if ((await Folder.exists(children)) || (await File.exists({ ...contents, deletedAt: null })))
      throw problem(409, 'Empty this folder or merge it into its parent.');
    await File.updateMany({ ...contents, deletedAt: { $ne: null } }, { folderId: folder.parentId });
    await folder.deleteOne();
  });
  sendSuccess(res);
});
module.exports = router;
