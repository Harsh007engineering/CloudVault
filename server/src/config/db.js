const mongoose = require('mongoose');
const config = require('./env');
let pending;
module.exports = async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  pending ??= mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 }).finally(() => {
    pending = null;
  });
  return pending;
};
