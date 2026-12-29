const mongoose = require('mongoose');
module.exports = mongoose.model(
  'Event',
  new mongoose.Schema({
    actor: mongoose.Schema.Types.ObjectId,
    target: mongoose.Schema.Types.ObjectId,
    action: String,
    at: { type: Date, default: Date.now, expires: 7776000 },
  })
);
