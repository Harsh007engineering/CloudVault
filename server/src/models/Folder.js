const m = require('mongoose');
const schema = new m.Schema(
  { userId: m.ObjectId, parentId: m.ObjectId, name: String },
  { timestamps: true }
);
schema.index({ userId: 1, parentId: 1, name: 1 }, { unique: true });
module.exports = m.model('Folder', schema);
