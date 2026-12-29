const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, index: true },
  storageKey: String,
  finalKey: String,
  originalName: String,
  size: Number,
  mimeType: String,
  folderId: mongoose.Schema.Types.ObjectId,
  replaceId: mongoose.Schema.Types.ObjectId,
  expires: { type: Date, index: true },
  state: String,
});
module.exports = mongoose.model('Upload', schema);
