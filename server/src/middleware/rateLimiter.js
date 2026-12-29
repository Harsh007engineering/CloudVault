const { createHmac } = require('node:crypto');
const mongoose = require('mongoose');
const config = require('../config/env');
const Counter = mongoose.model(
  'Counter',
  new mongoose.Schema({ _id: String, n: Number, expires: { type: Date, expires: 0 } })
);
function limit(group, max, minutes = 15) {
  return async (req, res, next) => {
    const window = minutes * 60000,
      slot = Math.floor(Date.now() / window);
    const id = createHmac('sha256', config.sessionSecret)
      .update([group, req.ip, slot].join('/'))
      .digest('hex');
    const { n } = await Counter.findByIdAndUpdate(
      id,
      { $inc: { n: 1 }, $setOnInsert: { expires: new Date((slot + 1) * window) } },
      { upsert: true, returnDocument: 'after' }
    );
    if (n > max) {
      res.set('Retry-After', String(Math.ceil(((slot + 1) * window - Date.now()) / 1000)));
      return res
        .status(429)
        .json({ success: false, message: 'Too many attempts. Please try again later.' });
    }
    next();
  };
}
module.exports = {
  authLimiter: limit('auth', 30),
  recoveryLimiter: limit('recovery', 12),
  uploadLimiter: limit('uploads', 120, 5),
  shareLimiter: limit('shares', 60, 5),
};
