const path = require('path');
const File = require('../models/File');
const User = require('../models/User');
const { name, id, literal } = require('../utils/validation');
const { purge } = require('../services/objects');
const { download } = require('../services/download');
const { sendSuccess, sendError } = require('../utils/response');

const getFiles = async (req, res, next) => {
  try {
    const { search, sort = 'date_desc', starred } = req.query;

    // Strict ownership filter: strictly authenticated user's ID
    const filter = { userId: req.user._id, deletedAt: null, deleting: null };

    if (starred === 'true') {
      filter.isStarred = true;
    }

    if (typeof search === 'string' && search.trim()) {
      filter.originalName = { $regex: literal(search), $options: 'i' };
    }

    // Sort order mapping
    const sortMap = {
      name_asc: { originalName: 1 },
      name_desc: { originalName: -1 },
      date_desc: { createdAt: -1 },
      date_asc: { createdAt: 1 },
      size_desc: { size: -1 },
      size_asc: { size: 1 },
      type_asc: { mimeType: 1 },
    };

    const sortOption = sortMap[sort] || { createdAt: -1 };

    const files = await File.find(filter).sort(sortOption);
    const totalFiles = await File.countDocuments({ userId: req.user._id });

    // Ensure storage numbers are up to date
    const freshUser = await User.findById(req.user._id);

    return sendSuccess(res, {
      files,
      totalFiles,
      storageUsed: freshUser.storageUsed,
      storageLimit: freshUser.storageLimit,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get single file metadata (with strict ownership check)
 */
const getFile = async (req, res, next) => {
  try {
    const file = await File.findOne({
      _id: id(req.params.id),
      deletedAt: null,
      deleting: null,
      userId: req.user._id,
    });

    if (!file) {
      return sendError(res, 'File not found.', 404);
    }

    return sendSuccess(res, { file });
  } catch (error) {
    next(error);
  }
};

/**
 * Download a file securely with strict ownership check and Cache-Control headers
 * Supports inline viewing for in-app previews (images, pdfs, text)
 */
const downloadFile = async (req, res, next) => {
  try {
    const file = await File.findOne({
      _id: id(req.params.id),
      deletedAt: null,
      deleting: null,
      userId: req.user._id,
    });

    if (!file) {
      return sendError(res, 'File not found.', 404);
    }

    return await download(res, file, req.query.inline === 'true' || req.query.view === 'true');
  } catch (error) {
    next(error);
  }
};

/**
 * Rename a file (updates metadata only, avoids expensive storage moving)
 */
const renameFile = async (req, res, next) => {
  try {
    const { newName } = req.body;

    if (!newName || !newName.trim()) {
      return sendError(res, 'New filename is required.', 400);
    }

    const file = await File.findOne({
      _id: id(req.params.id),
      deletedAt: null,
      deleting: null,
      userId: req.user._id,
    });

    if (!file) {
      return sendError(res, 'File not found.', 404);
    }

    let sanitized = name(newName);

    // Preserve original extension if user didn't specify one
    const originalExt = path.extname(file.originalName).toLowerCase();
    const newExt = path.extname(sanitized).toLowerCase();

    if (!newExt && originalExt) {
      sanitized += originalExt;
    }

    if (newExt && newExt !== originalExt) return sendError(res, 'Keep the original extension.', 400);
    file.originalName = sanitized;
    await file.save();

    return sendSuccess(res, { file }, 'File renamed successfully.');
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a file permanently from storage and database
 */
const batchDelete = async (req, res) => {
  const userId = req.user._id;
  const ids = req.params.id ? [req.params.id] : req.body.fileIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > 500)
    return sendError(res, 'Select 1 to 500 files.', 400);
  const deletedIds = [];
  for (const fileId of new Set(ids.map(id))) deletedIds.push(await purge(userId, { _id: fileId }));
  const { storageUsed, storageLimit } = await User.findById(userId);
  return sendSuccess(res, { deletedIds, deletedCount: deletedIds.length, storageUsed, storageLimit });
};
const deleteFile = batchDelete;
const toggleStar = async (req, res, next) => {
  try {
    const file = await File.findOne({
      _id: id(req.params.id),
      deletedAt: null,
      deleting: null,
      userId: req.user._id,
    });

    if (!file) {
      return sendError(res, 'File not found.', 404);
    }

    file.isStarred = !file.isStarred;
    await file.save();

    return sendSuccess(res, { file }, file.isStarred ? 'File marked as starred.' : 'File unstarred.');
  } catch (error) {
    next(error);
  }
};

const getStorageStats = async (req, res, next) => {
  try {
    const files = await File.find({ userId: req.user._id });

    const breakdown = {
      documents: { count: 0, bytes: 0, label: 'Documents' },
      images: { count: 0, bytes: 0, label: 'Images' },
      spreadsheets: { count: 0, bytes: 0, label: 'Spreadsheets' },
      presentations: { count: 0, bytes: 0, label: 'Presentations' },
      code: { count: 0, bytes: 0, label: 'Code' },
      archives: { count: 0, bytes: 0, label: 'Archives' },
      other: { count: 0, bytes: 0, label: 'Other' },
    };

    for (const file of files) {
      const ext = path.extname(file.originalName).toLowerCase();
      if (['.pdf', '.doc', '.docx', '.txt'].includes(ext)) {
        breakdown.documents.count += 1;
        breakdown.documents.bytes += file.size;
      } else if (['.jpg', '.jpeg', '.png'].includes(ext)) {
        breakdown.images.count += 1;
        breakdown.images.bytes += file.size;
      } else if (['.xls', '.xlsx'].includes(ext)) {
        breakdown.spreadsheets.count += 1;
        breakdown.spreadsheets.bytes += file.size;
      } else if (['.ppt', '.pptx'].includes(ext)) {
        breakdown.presentations.count += 1;
        breakdown.presentations.bytes += file.size;
      } else if (
        [
          '.py',
          '.java',
          '.cpp',
          '.c',
          '.cs',
          '.js',
          '.jsx',
          '.ts',
          '.tsx',
          '.html',
          '.css',
          '.json',
          '.sql',
          '.sh',
          '.md',
        ].includes(ext)
      ) {
        breakdown.code.count += 1;
        breakdown.code.bytes += file.size;
      } else if (['.zip', '.rar', '.7z'].includes(ext)) {
        breakdown.archives.count += 1;
        breakdown.archives.bytes += file.size;
      } else {
        breakdown.other.count += 1;
        breakdown.other.bytes += file.size;
      }
    }

    const freshUser = await User.findById(req.user._id);

    return sendSuccess(res, {
      breakdown,
      storageUsed: freshUser.storageUsed,
      storageLimit: freshUser.storageLimit,
      totalFiles: files.length,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFiles,
  getFile,
  downloadFile,
  renameFile,
  deleteFile,
  toggleStar,
  batchDelete,
  getStorageStats,
};
