const transaction = require('./transactions');
const Folder = require('../models/Folder');
const User = require('../models/User');
const { problem } = require('../middleware/errorHandler');
const { id } = require('../utils/validation');
async function parent(userId, value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' && !require('mongoose').isObjectIdOrHexString(value))
    throw problem(400, 'Invalid folder.');
  if (!(await Folder.exists({ userId, _id: id(String(value)) })))
    throw problem(404, 'Folder unavailable.');
  return value;
}
// Serialize folder structure and filename changes on the owner document.
function locked(userId, fn) {
  return transaction(async () => {
    if (
      !(await User.findOneAndUpdate(
        { _id: userId, deletingAccount: { $ne: true } },
        { $inc: { revision: 1 } }
      ))
    )
      throw problem(409, 'Account unavailable.');
    return fn();
  });
}
module.exports = { parent, locked };
