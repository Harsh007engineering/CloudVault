const m = require('mongoose');
module.exports = m.model(
  'Share',
  new m.Schema({
    userId: { type: m.ObjectId, index: true },
    fileId: { type: m.ObjectId, index: true },
    tokenHash: { type: String, unique: true },
    passwordHash: String,
    views: { type: Number, default: 0 },
    downloads: { type: Number, default: 0 },
    expires: { type: Date, expires: 0 },
  })
);
