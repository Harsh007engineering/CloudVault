const { problem } = require('../middleware/errorHandler');
function id(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value))
    throw problem(400, 'Invalid identifier.');
  return value;
}
const literal = (value) =>
  String(value)
    .trim()
    .slice(0, 120)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function name(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 200 ||
    !value.isWellFormed() ||
    /^[.]|[\\/:*?"<>|\p{Cc}\p{Cf}]|[.]$/u.test(value.trim())
  )
    throw problem(400, 'Choose a valid name up to 200 characters, without path separators.');
  return value.trim().normalize('NFC');
}
module.exports = { literal, id, name };
