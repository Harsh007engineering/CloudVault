const path = require('path');
const config = require('../config/env');

// Supported extensions and their expected MIME types
const SUPPORTED_TYPES = {
  '.mp3': ['audio/mpeg'],
  '.mp4': ['video/mp4'],
  '.csv': ['text/csv', 'text/plain', 'application/vnd.ms-excel'],
  '.svg': ['text/plain', 'image/svg+xml'],
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.txt': ['text/plain', 'application/octet-stream'],
  '.ppt': ['application/vnd.ms-powerpoint'],
  '.pptx': ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.zip': ['application/zip', 'application/x-zip-compressed', 'multipart/x-zip'],
  // Code & Laboratory Assignment Formats
  '.py': ['text/plain', 'text/x-python-script', 'text/x-python', 'application/octet-stream'],
  '.java': ['text/plain', 'text/x-java-source', 'application/octet-stream'],
  '.cpp': ['text/plain', 'text/x-c++src', 'text/x-c', 'application/octet-stream'],
  '.c': ['text/plain', 'text/x-c', 'application/octet-stream'],
  '.cs': ['text/plain', 'application/octet-stream'],
  '.js': ['text/plain', 'application/javascript', 'text/javascript', 'application/octet-stream'],
  '.jsx': ['text/plain', 'application/javascript', 'text/javascript', 'application/octet-stream'],
  '.ts': [
    'text/plain',
    'video/mp2t',
    'text/typescript',
    'application/x-typescript',
    'application/octet-stream',
  ],
  '.tsx': ['text/plain', 'application/x-typescript', 'application/octet-stream'],
  '.html': ['text/plain', 'text/html', 'application/octet-stream'],
  '.css': ['text/plain', 'text/css', 'application/octet-stream'],
  '.json': ['text/plain', 'application/json', 'application/octet-stream'],
  '.sql': ['text/plain', 'application/sql', 'application/octet-stream'],
  '.sh': ['text/plain', 'application/x-sh', 'application/octet-stream'],
  '.md': ['text/plain', 'text/markdown', 'application/octet-stream'],
};

const { problem } = require('../middleware/errorHandler');
function validate(filename, type, size) {
  const ext = path.extname(filename).toLowerCase();
  const allowed = SUPPORTED_TYPES[ext];
  if (
    !allowed ||
    typeof type !== 'string' ||
    (type && type !== 'application/octet-stream' && !allowed.includes(type))
  )
    throw problem(400, 'Unsupported extension or mismatched media type.');
  if (!Number.isSafeInteger(size) || size < 1 || size > config.maxFileSize)
    throw problem(400, 'Choose a non-empty file up to ' + config.maxFileSize / 1048576 + ' MiB.');
  return { ext, mimeType: allowed[0] };
}
function validBytes(filename, b) {
  const ext = path.extname(filename).toLowerCase();
  const hex = b.toString('hex');
  if (['.docx', '.xlsx', '.pptx', '.zip'].includes(ext)) return /^504b(0304|0506|0708)/.test(hex);
  if (['.doc', '.ppt', '.xls'].includes(ext)) return hex.startsWith('d0cf11e0a1b11ae1');
  if (ext === '.pdf') return hex.startsWith('255044462d');
  if (ext === '.png') return hex.startsWith('89504e470d0a1a0a');
  if (['.jpg', '.jpeg'].includes(ext)) return hex.startsWith('ffd8ff');
  if (ext === '.mp4') return b.subarray(4, 8).toString() === 'ftyp';
  if (ext === '.mp3') return /^(494433|ff[ef])/.test(hex);
  return b.length > 0 && !b.includes(0) && !hex.startsWith('4d5a');
}
module.exports = { SUPPORTED_TYPES, validate, validBytes };
